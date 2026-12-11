"""Arena: the instruments that reason, not just display.

* negotiate  — a partner that bargains back, built from that partner's own notes, credit and payment history
* butterfly  — one decision, its knock-on effects in waves over 90 days
* autopsy    — a lost deal's likelihood rebuilt from its event trail, with the moments that mattered
* briefing   — each seat's three most important actions this morning

Everything is deterministic arithmetic over a few hundred rows: no model calls, fits the free tier.
"""

from __future__ import annotations

import statistics
from collections import Counter
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlmodel import Session, func, select

from app.api.atlas import NAMES, _acc_scope, _open
from app.api.atlas import fading as _fading
from app.core.db import get_session
from app.core.security import Principal, current_principal
from app.models import OPEN_STATUSES, Account, DealRequest, Interaction, Opportunity, OpportunityEvent, OppStatus, SalesRep, SourceRecord, Transaction
from app.models_ext.channel import RegistrationConflict
from app.models_ext.rebate import RebateClaim
from app.models_ext.service import ServiceTicket
from app.services.scope import check_account
from app.state import state

router = APIRouter(prefix="/api/arena", tags=["arena"])


def _staff(p: Principal) -> None:
    if p.role == "partner":
        raise HTTPException(403, "staff only")


def _opp(s: Session, p: Principal, oid: int) -> tuple[Opportunity, Account]:
    o = s.get(Opportunity, oid)
    if not o:
        raise HTTPException(404, "no such deal")
    check_account(s, p, o.account_id)
    return o, s.get(Account, o.account_id)  # type: ignore[return-value]


def _rival(notes: list[Interaction]) -> tuple[str | None, int]:
    hits = Counter(v for n in notes for k, v in NAMES.items() if k in n.note.lower())
    return (hits.most_common(1)[0][0] if hits else None), sum(hits.values())


def _margin_rate(s: Session, aid: int) -> float:
    amt, gm = s.exec(select(func.sum(Transaction.amount), func.sum(Transaction.gross_margin)).where(Transaction.account_id == aid)).one()
    return (gm or 0) / amt if amt else 0.08


def _spend(s: Session, aid: int, days: int) -> float:
    return s.exec(select(func.sum(Transaction.amount)).where(Transaction.account_id == aid, Transaction.tx_date >= state.now.date() - timedelta(days=days))).one() or 0.0


# ================================================================== negotiation simulator
class Move(BaseModel):
    discount: float = Field(0, ge=0, le=0.2)
    credit_days: int = Field(0, ge=0, le=45)
    amc: bool = False
    express: bool = False


class Negotiation(BaseModel):
    moves: list[Move] = Field(default_factory=list, max_length=8)


AMC_VERTICALS = {"education", "healthcare", "hospitality", "government", "corporate", "bfsi"}


def _profile(s: Session, o: Opportunity, a: Account) -> dict[str, Any]:
    """The partner's hidden negotiating position, derived from what CNL already knows about them."""
    notes = list(s.exec(select(Interaction).where(Interaction.account_id == a.id).order_by(Interaction.ts.desc()).limit(40)).all())  # type: ignore[union-attr]
    rival, mentions = _rival(notes)
    sent = statistics.fmean([n.sentiment for n in notes]) if notes else 0.0
    pressure = min(1.0, mentions / 6)
    cash_tight = a.avg_payment_days > 50 or (a.credit_limit and a.credit_used / a.credit_limit > 0.8)
    jitter = ((a.id * 37) % 7) / 1000
    reservation = round(min(0.09, max(0.01, 0.015 + 0.045 * pressure + 0.02 * max(0.0, -sent) + (0.01 if a.tier in ("platinum", "gold") else 0) + jitter)), 4)
    urgent = bool(o.due_by and o.due_by - state.now < timedelta(days=21))
    return {
        "rival": rival, "mentions": mentions, "sentiment": round(sent, 2), "cash_tight": bool(cash_tight), "urgent": urgent,
        "reservation": reservation, "opening": round(reservation + 0.03 + 0.01 * pressure, 3),
        "patience": 3 + (2 if sent > 0.2 else 1 if sent > -0.1 else 0),
        # what each concession is worth to this partner, in discount points
        "worth": {"credit15": 0.012 if cash_tight else 0.004, "amc": 0.009 if (a.vertical or "").lower() in AMC_VERTICALS else 0.004, "express": 0.006 if urgent else 0.002},
    }


def _value(m: Move, pr: dict[str, Any]) -> float:
    w = pr["worth"]
    return m.discount + w["credit15"] * (m.credit_days / 15) + (w["amc"] if m.amc else 0) + (w["express"] if m.express else 0)


def _cost(m: Move, o: Opportunity) -> float:
    """What the move costs CNL. An AMC costs a little to service but brings back recurring margin."""
    v = o.est_value
    annuity = max(o.est_annuity or 0, v * 0.05)
    return m.discount * v + v * 0.12 * m.credit_days / 365 + (0.003 * v - 0.3 * annuity * 0.5 if m.amc else 0) + (0.0025 * v if m.express else 0)


def _best(o: Opportunity, pr: dict[str, Any]) -> tuple[Move, float]:
    best: tuple[Move, float] | None = None
    for d in range(0, 25):
        for cd in (0, 15, 30):
            for amc in (False, True):
                for ex in (False, True):
                    m = Move(discount=d * 0.005, credit_days=cd, amc=amc, express=ex)
                    if _value(m, pr) >= pr["reservation"]:
                        c = _cost(m, o)
                        if best is None or c < best[1]:
                            best = (m, c)
    return best  # type: ignore[return-value]


@router.get("/negotiate")
def negotiation_deals(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> list[dict[str, Any]]:
    """Open deals worth practising on: the largest in proposal or negotiation within the seat's scope."""
    _staff(p)
    accs = _acc_scope(s, p)
    deals = [o for o in _open(s, accs) if o.status in (OppStatus.PROPOSAL, OppStatus.NEGOTIATION, OppStatus.CONTACTED)]
    deals.sort(key=lambda o: -o.est_value)
    return [{"id": o.id, "title": o.title, "account": accs[o.account_id].name, "city": accs[o.account_id].city, "value": round(o.est_value), "margin": round(o.est_margin), "status": o.status.value} for o in deals[:14]]


@router.post("/negotiate/{oid}")
def negotiate(oid: int, body: Negotiation, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Replay the rep's offers against the partner and return the partner's next reply. Stateless: the client sends every move."""
    _staff(p)
    o, a = _opp(s, p, oid)
    pr = _profile(s, o, a)
    first = a.name.split()[0]
    rival = pr["rival"] or "another distributor"
    mood, status, line, counter = 1.0, "open", "", pr["opening"]
    if pr["rival"]:
        line = f"We need {pr['opening'] * 100:.1f}% off to do this. {rival} has been quoting us lower, you know that."
    else:
        line = f"Margins are thin this quarter. We need {pr['opening'] * 100:.1f}% off to close."
    prev: Move | None = None
    said: set[str] = set()  # each argument is made once; after that the partner just counters
    for i, m in enumerate(body.moves):
        eff = _value(m, pr)
        if eff >= pr["reservation"]:
            status, line = "deal", f"Done. Send the PO at these terms and we'll sign today. Good working with you."
            break
        gap = pr["reservation"] - eff
        mood -= 0.16 + gap * 5
        back = prev is not None and _value(m, pr) < _value(prev, pr) - 1e-9
        if back:
            mood -= 0.25
        counter = max(pr["reservation"] + 0.004, pr["opening"] - (pr["opening"] - pr["reservation"]) * (i + 1) / pr["patience"])
        counter = round(round(counter * 200) / 200, 3)
        if mood <= 0.15 or i + 1 >= pr["patience"] + 1:
            status, line = "walked", f"We'll go with {rival} on this one. Maybe next quarter."
            break
        if back:
            line = "You offered us more last time. That doesn't build trust."
        elif pr["cash_tight"] and m.credit_days < 30 and "credit" not in said:
            said.add("credit")
            line = f"Our customers pay us late: we run at {a.avg_payment_days} days. Longer credit would help us more than another point off."
        elif pr["worth"]["amc"] > 0.005 and not m.amc and "amc" not in said:
            said.add("amc")
            line = f"If the AMC came bundled, our {a.vertical.lower()} customers would sign faster. Then we could talk."
        elif pr["urgent"] and not m.express and "express" not in said:
            said.add("express")
            line = "The customer wants this installed this month. Can you guarantee the delivery date?"
        elif mood < 0.4:
            line = f"I'm running out of reasons to stay. {counter * 100:.1f}%, or terms that are worth as much, or we're done."
        else:
            line = f"Closer. Meet us at {counter * 100:.1f}% and we have a deal."
        prev = m
    last = body.moves[-1] if body.moves else Move()
    out: dict[str, Any] = {
        "deal": {"id": o.id, "title": o.title, "value": round(o.est_value), "margin": round(o.est_margin)},
        "partner": {"name": a.name, "first": first, "city": a.city, "tier": a.tier, "vertical": a.vertical, "payment_days": a.avg_payment_days, "rival": pr["rival"],
                    "hints": [h for h in [f"Mentions {pr['rival']} in {pr['mentions']} recent notes" if pr["rival"] else None,
                                          f"Pays in {a.avg_payment_days} days" + (", cash looks tight" if pr["cash_tight"] else ""),
                                          f"{a.vertical} customers" + (" value an AMC" if pr["worth"]["amc"] > 0.005 else ""),
                                          "Customer deadline is close" if pr["urgent"] else None] if h]},
        "round": len(body.moves), "patience": pr["patience"], "status": status, "line": line, "counter": counter, "mood": round(max(0.0, mood), 2),
        "cost": round(_cost(last, o)), "margin_left": round(o.est_margin - _cost(last, o)),
    }
    if status != "open":
        bm, bc = _best(o, pr)
        mine = o.est_margin - _cost(last, o) if status == "deal" else 0.0
        opt = o.est_margin - bc
        score = 0 if status == "walked" else round(100 * max(0.0, min(1.0, mine / opt))) if opt > 0 else 50
        out["reveal"] = {
            "reservation": pr["reservation"], "worth": pr["worth"], "best": bm.model_dump(), "best_margin": round(opt), "your_margin": round(mine), "score": score,
            "verdict": ("Walked away. They needed less than you think, but in a different shape." if status == "walked"
                        else "Masterful: almost nothing left on the table." if score >= 92
                        else "Good deal, but some margin went to discount that a concession could have bought." if score >= 70
                        else "Closed, at a price: a cheaper mix of terms would have done it."),
        }
    return out


# ================================================================== butterfly effect
def _node(nodes: list, id_: str, label: str, detail: str, day: int, impact: float, wave: int, parent: str, kind: str, who: str = "CNL") -> None:
    nodes.append({"id": id_, "label": label, "detail": detail, "day": day, "impact": round(impact), "wave": wave, "parent": parent, "kind": kind, "who": who})


@router.get("/butterfly/options")
def butterfly_options(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    _staff(p)
    accs = _acc_scope(s, p)
    top = sorted(accs.values(), key=lambda a: -a.credit_used)[:30]
    reps = [{"id": r.id, "name": r.name, "division": r.division_code, "region": r.region} for r in s.exec(select(SalesRep).where(SalesRep.role == "rep")).all()] if p.role in ("head", "steward") else []
    divs = list(s.exec(select(Transaction.division_code).group_by(Transaction.division_code)).all())
    return {"accounts": [{"id": a.id, "name": a.name, "city": a.city, "credit_limit": round(a.credit_limit), "credit_used": round(a.credit_used)} for a in top], "divisions": divs, "reps": reps}


@router.get("/butterfly")
def butterfly(lever: str = Query(..., pattern="^(credit_cut|price_rise|rep_leaves)$"), target: str = Query(...), size: float = Query(0.3, ge=0.01, le=0.6),
              s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """One decision and the knock-on effects it sets off, wave by wave, over the next 90 days."""
    _staff(p)
    accs = _acc_scope(s, p)
    nodes: list[dict[str, Any]] = []
    now = state.now
    if lever == "credit_cut":
        a = accs.get(int(target)) if target.isdigit() else None
        if not a:
            raise HTTPException(404, "partner not in your scope")
        title = f"Cut {a.name}'s credit limit by {round(size * 100)}%"
        _node(nodes, "root", title, f"From {a.credit_limit / 1e5:.1f} L to {a.credit_limit * (1 - size) / 1e5:.1f} L", 0, 0, 0, "", "decision")
        headroom = max(0.0, a.credit_limit * (1 - size) - a.credit_used)
        risk = 0.02 + 0.002 * max(0, a.avg_payment_days - 45)
        _node(nodes, "exposure", "Bad-debt exposure falls", f"{risk * 100:.1f}% default risk on the {min(a.credit_used, a.credit_limit * size) / 1e5:.1f} L no longer extended", 2, min(a.credit_used, a.credit_limit * size) * risk, 1, "root", "risk")
        opps = sorted([o for o in _open(s, {a.id: a}) if o.est_value > headroom], key=lambda o: -o.est_value)[:3]
        for o in opps:
            _node(nodes, f"opp{o.id}", f"Deal stalls: {o.title[:38]}", f"₹{o.est_value / 1e5:.1f} L no longer fits the {headroom / 1e5:.1f} L headroom", 5, -o.probability * o.est_margin, 1, "root", "deal")
        m90 = _spend(s, a.id, 90)
        dep = a.credit_used / a.credit_limit if a.credit_limit else 0.5
        mr = _margin_rate(s, a.id)
        lost = m90 * size * dep * 0.8
        _node(nodes, "volume", "Partner orders less", f"Buys on credit {round(dep * 100)}% of the time: ~₹{lost / 1e5:.1f} L less volume next quarter", 30, -lost * mr, 2, "root", "revenue")
        q_before, q_after = m90, m90 - lost
        ladder = [(1_500_000, 0.01), (4_000_000, 0.02), (8_000_000, 0.03)]
        rate = lambda t: max([r for thr, r in ladder if t >= thr], default=0.0)  # noqa: E731
        if rate(q_after) < rate(q_before):
            _node(nodes, "slab", "Partner drops a rebate slab", f"Brand rebate falls from {rate(q_before) * 100:.0f}% to {rate(q_after) * 100:.0f}%: the partner loses ₹{(q_before * rate(q_before) - q_after * rate(q_after)) / 1e5:.1f} L",
                  40, 0, 2, "volume", "partner", who=a.name)
        notes = list(s.exec(select(Interaction).where(Interaction.account_id == a.id).order_by(Interaction.ts.desc()).limit(40)).all())  # type: ignore[union-attr]
        rival, _ = _rival(notes)
        churn = 0.08 + 0.3 * size * dep
        annual_margin = _spend(s, a.id, 365) * mr
        _node(nodes, "rival", f"{rival or 'A competitor'} gets a foot in the door", f"Churn risk up {round(churn * 100)} points: a quarter of a year's margin at risk", 60, -annual_margin * churn * 0.25, 3, "volume", "competitor", who=rival or "Competitor")
        peers = [x for x in accs.values() if x.city == a.city and x.id != a.id][:40]
        peers.sort(key=lambda x: -_spend(s, x.id, 90))
        for x in peers[:2]:
            _node(nodes, f"peer{x.id}", f"{x.name} picks up some of the volume", "Same city: about 15% of the lost orders move to a peer CNL partner", 75, lost * 0.15 * mr, 3, "volume", "peer", who=x.name)
        _node(nodes, "cash", "Working capital released", f"₹{min(a.credit_used, a.credit_limit * size) / 1e5:.1f} L less tied up at 12% a year", 90, min(a.credit_used, a.credit_limit * size) * 0.12 * 0.25, 3, "exposure", "cash")
    elif lever == "price_rise":
        div = target
        title = f"Raise {div} prices by {size * 100:.0f}%"
        _node(nodes, "root", title, "Across every partner buying the division", 0, 0, 0, "", "decision")
        since = now.date() - timedelta(days=90)
        rows = s.exec(select(Transaction.account_id, func.sum(Transaction.amount), func.sum(Transaction.gross_margin)).where(Transaction.division_code == div, Transaction.tx_date >= since, Transaction.account_id.in_(list(accs))).group_by(Transaction.account_id)).all()  # type: ignore[union-attr]
        if not rows:
            raise HTTPException(404, "no sales in this division within your scope")
        R = sum(r[1] or 0 for r in rows)
        talk: Counter = Counter()
        for aid, note in s.exec(select(Interaction.account_id, Interaction.note).where(Interaction.ts >= now - timedelta(days=180), Interaction.account_id.in_([r[0] for r in rows]))).all():  # type: ignore[union-attr]
            if any(k in note.lower() for k in NAMES):
                talk[aid] += 1  # partners who mention competitors are the ones who will shop around
        sensitive = sorted([r for r in rows if talk.get(r[0], 0) >= 1], key=lambda r: -(r[1] or 0))
        loyal = [r for r in rows if talk.get(r[0], 0) == 0]
        el_s, el_l = min(0.95, 10 * size + 150 * size * size), min(0.8, 3 * size + 60 * size * size)  # distribution is price-shopped, and the response grows faster than the price
        kept = sum((r[1] or 0) * (1 - el_s) for r in sensitive) + sum((r[1] or 0) * (1 - el_l) for r in loyal)
        _node(nodes, "uplift", "Margin up on every order that stays", f"{size * 100:.0f}% on ₹{kept / 1e7:.1f} Cr of the ₹{R / 1e7:.1f} Cr quarter that keeps buying", 7, kept * size, 1, "root", "revenue")
        for aid, amt, gm in sensitive[:3]:
            _node(nodes, f"sens{aid}", f"{accs[aid].name} shops around", f"Quotes competitors: ~{round(el_s * 100)}% of its {div} volume moves", 28, -(gm or 0) * el_s, 2, "root", "competitor", who=accs[aid].name)
        rest = sum((r[2] or 0) for r in sensitive[3:]) * el_s
        if rest:
            _node(nodes, "sens_rest", f"{max(0, len(sensitive) - 3)} more price-sensitive partners move orders", f"Same {round(el_s * 100)}% switch, smaller accounts", 35, -rest, 2, "root", "competitor")
        if loyal:
            _node(nodes, "loyal", f"{len(loyal)} loyal partners buy a little less", f"About {round(el_l * 100)}% less volume: their customers feel the price too", 45, -sum((r[2] or 0) for r in loyal) * el_l, 2, "root", "revenue")
        deals = [o for o in _open(s, accs) if o.lead_division == div]
        dv = sum(o.probability * o.est_margin for o in deals) * 2 * size
        if deals:
            _node(nodes, "pipe", f"{len(deals)} open {div} deals get harder", f"Win probability down {round(2 * size * 100)}% relative", 21, -dv, 2, "root", "deal")
        rivals = Counter()
        for n in s.exec(select(Interaction).where(Interaction.ts >= now - timedelta(days=180), Interaction.account_id.in_([r[0] for r in sensitive]))).all():  # type: ignore[union-attr]
            for k, v in NAMES.items():
                if k in n.note.lower():
                    rivals[v] += 1
        tot = sum(rivals.values()) or 1
        for name, c in rivals.most_common(2):
            _node(nodes, f"rv{name}", f"{name} wins the switched orders", f"{round(100 * c / tot)}% of competitor mentions among these partners", 60, 0, 3, "sens_rest" if rest else "root", "competitor", who=name)
        _node(nodes, "price_ref", "New price becomes the reference", "Next quarter's rebate slabs and deal-desk floors move with it (not counted in the 90 days)", 90, 0, 3, "uplift", "revenue")
    else:  # rep_leaves
        if p.role not in ("head", "steward"):
            raise HTTPException(403, "only the head or steward can model a rep leaving")
        r = s.get(SalesRep, int(target)) if target.isdigit() else None
        if not r:
            raise HTTPException(404, "no such rep")
        title = f"{r.name} leaves CNL"
        _node(nodes, "root", title, f"{r.division_code} · {r.region}", 0, 0, 0, "", "decision")
        mine = [o for o in s.exec(select(Opportunity).where(Opportunity.lead_rep_id == r.id, Opportunity.status.in_(list(OPEN_STATUSES)))).all()]  # type: ignore[attr-defined]
        exp = sum(o.probability * o.est_margin for o in mine)
        _node(nodes, "orphans", f"{len(mine)} open deals lose their owner", "Some slip while the router reassigns", 3, -exp * 0.15, 1, "root", "deal")
        peers = s.exec(select(SalesRep).where(SalesRep.division_code == r.division_code, SalesRep.id != r.id, SalesRep.role == "rep")).all()
        load = dict(s.exec(select(Opportunity.lead_rep_id, func.count()).where(Opportunity.status.in_(list(OPEN_STATUSES))).group_by(Opportunity.lead_rep_id)).all())  # type: ignore[attr-defined]
        for peer in sorted(peers, key=lambda x: load.get(x.id, 0))[:2]:
            share = len(mine) // max(1, min(2, len(peers)))
            over = load.get(peer.id, 0) + share - peer.capacity
            _node(nodes, f"peer{peer.id}", f"{peer.name} takes ~{share} deals", f"Load {load.get(peer.id, 0)} → {load.get(peer.id, 0) + share} of {peer.capacity}" + (": over capacity, SLAs slip" if over > 0 else ""),
                  14, -(exp * 0.05 if over > 0 else 0), 2, "orphans", "people", who=peer.name)
        close = s.exec(select(Interaction.account_id, func.count()).where(Interaction.rep_id == r.id).group_by(Interaction.account_id).order_by(func.count().desc()).limit(3)).all()
        for aid, n in close:
            a = s.get(Account, aid)
            if a:
                am = _spend(s, aid, 365) * _margin_rate(s, aid)
                _node(nodes, f"rel{aid}", f"{a.name} misses its contact", f"{n} conversations were with {r.name.split()[0]}: churn risk up 8 points", 45, -am * 0.08 * 0.25, 3, "root", "partner", who=a.name)
        _node(nodes, "twin", "Account twins keep the history", "The new owner starts with every note, deal and signal: a third of the slippage comes back", 30, exp * 0.05, 3, "orphans", "recovery")
    days = list(range(0, 91, 5))
    timeline = [{"day": d, "net": round(sum(n["impact"] for n in nodes if n["day"] <= d))} for d in days]
    pos = sum(n["impact"] for n in nodes if n["impact"] > 0)
    neg = sum(n["impact"] for n in nodes if n["impact"] < 0)
    return {"lever": lever, "title": title, "nodes": nodes, "timeline": timeline, "net": round(pos + neg), "gain": round(pos), "loss": round(neg)}


# ================================================================== deal autopsy
DELTA = {"assigned": 0.02, "accepted": 0.05, "contacted": 0.06, "proposal": 0.1, "negotiation": 0.08, "deal_desk": 0.03, "shared": 0.04,
         "escalated": -0.07, "reassigned": -0.06, "nurture": -0.1}
LESSON = {
    "escalated": "Nobody picked it up inside the SLA, so the router escalated. Accepting on time keeps the partner's confidence.",
    "reassigned": "The deal changed hands mid-way and the relationship reset.",
    "silence": "Nobody spoke to the partner at this stage. A call here keeps the deal warm.",
    "competitor": "A competitor was quoting from here. This was the moment for a counter-offer or a bundle.",
    "unhappy": "The partner was unhappy here, and it went unanswered.",
    "nurture": "Parked in nurture: momentum was lost.",
    "slow": "This stage dragged. On won deals the next step comes much sooner.",
}
REASON_FIX = {
    "credit": "Credit was the blocker. A temporary limit raise or a split delivery against the existing headroom could have kept it alive: try it on the what-if dial.",
    "price": "Lost on price. A bundled AMC or longer credit often beats a straight discount: rehearse it in the negotiation simulator.",
    "postponed": "The customer postponed. Keep it in nurture with a dated follow-up instead of closing it as lost.",
}


@router.get("/autopsy")
def lost_deals(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> list[dict[str, Any]]:
    _staff(p)
    accs = _acc_scope(s, p)
    lost = [o for o in s.exec(select(Opportunity).where(Opportunity.status == OppStatus.LOST)).all() if o.account_id in accs]
    reasons = {e.opportunity_id: e.detail for e in s.exec(select(OpportunityEvent).where(OpportunityEvent.kind == "lost")).all()}
    steps = dict(s.exec(select(OpportunityEvent.opportunity_id, func.count()).where(OpportunityEvent.opportunity_id.in_([o.id for o in lost])).group_by(OpportunityEvent.opportunity_id)).all())  # type: ignore[union-attr]
    lost.sort(key=lambda o: (-steps.get(o.id, 0), -o.est_value))  # the richest stories first
    return [{"id": o.id, "title": o.title, "account": accs[o.account_id].name, "value": round(o.est_value), "reason": (reasons.get(o.id) or "").replace("Lost — ", ""),
             "closed_at": (o.closed_at or o.created_at).isoformat(), "steps": steps.get(o.id, 0)} for o in lost[:40]]


@router.get("/autopsy/{oid}")
def autopsy(oid: int, s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Rebuild how likely the deal looked at every step, and find the moments it slipped."""
    _staff(p)
    o, a = _opp(s, p, oid)
    evs = list(s.exec(select(OpportunityEvent).where(OpportunityEvent.opportunity_id == oid).order_by(OpportunityEvent.ts)).all())  # type: ignore[arg-type]
    start = o.created_at
    end = o.closed_at or (evs[-1].ts if evs else state.now)
    notes = list(s.exec(select(Interaction).where(Interaction.account_id == a.id, Interaction.ts >= start - timedelta(days=30), Interaction.ts <= end)).all())
    items: list[dict[str, Any]] = [{"ts": e.ts, "kind": e.kind, "actor": e.actor, "detail": e.detail} for e in evs]
    for n in notes:
        low = n.note.lower()
        rival = next((v for k, v in NAMES.items() if k in low), None)
        kind = "competitor" if rival else "unhappy" if n.sentiment < -0.3 else "warm" if n.sentiment > 0.4 else "talk"
        items.append({"ts": n.ts, "kind": kind, "actor": n.channel, "detail": n.note, "rival": rival})
    # a stage that took far longer than it does on deals CNL wins is a moment too
    won_ids = [w.id for w in s.exec(select(Opportunity).where(Opportunity.status == OppStatus.WON, Opportunity.kind == o.kind)).all()][:200]
    stage_gaps: dict[str, list[float]] = {}
    last_ts: dict[int, datetime] = {}
    for oid_, k, ts in s.exec(select(OpportunityEvent.opportunity_id, OpportunityEvent.kind, OpportunityEvent.ts).where(OpportunityEvent.opportunity_id.in_(won_ids)).order_by(OpportunityEvent.opportunity_id, OpportunityEvent.ts)).all():  # type: ignore[union-attr,arg-type]
        if oid_ in last_ts and k in ("accepted", "contacted", "proposal", "negotiation"):
            stage_gaps.setdefault(k, []).append((ts - last_ts[oid_]).total_seconds() / 3600)
        last_ts[oid_] = ts
    med = {k: statistics.median(v) for k, v in stage_gaps.items() if v}
    prev_ts = start
    for e in evs:
        if e.kind in med and med[e.kind] > 0:
            h = (e.ts - prev_ts).total_seconds() / 3600
            if h > 1.8 * med[e.kind] and h - med[e.kind] > 12:
                items.append({"ts": e.ts - timedelta(seconds=1), "kind": "slow", "actor": "—", "detail": f"Reaching '{e.kind}' took {h / 24:.1f} days; deals CNL wins take {med[e.kind] / 24:.1f}"})
        prev_ts = e.ts
    items.sort(key=lambda x: x["ts"])
    # silences longer than two weeks become moments of their own
    filled: list[dict[str, Any]] = []
    for i, it in enumerate(items):
        if filled and (it["ts"] - filled[-1]["ts"]).days > 14 and it["kind"] != "lost":
            gap = (it["ts"] - filled[-1]["ts"]).days
            filled.append({"ts": filled[-1]["ts"] + timedelta(days=gap // 2), "kind": "silence", "actor": "—", "detail": f"{gap} days without a conversation or a step"})
        filled.append(it)
    p0 = o.probability if 0.05 < o.probability < 0.95 else 0.4
    pv = p0
    deltas = {"competitor": -0.06, "unhappy": -0.05, "warm": 0.03, "talk": 0.01, "silence": -0.05, "slow": -0.05}
    out = []
    for it in filled:
        d = -pv if it["kind"] == "lost" else DELTA.get(it["kind"], deltas.get(it["kind"], 0.0))
        pv = 0.0 if it["kind"] == "lost" else min(0.95, max(0.03, pv + d))
        out.append({**it, "ts": it["ts"].isoformat(), "day": (it["ts"] - start).days, "delta": round(d, 3), "p": round(pv, 3)})
    bad = sorted([x for x in out if x["delta"] < 0 and x["kind"] != "lost"], key=lambda x: x["delta"])[:3]
    moments = [{"day": x["day"], "kind": x["kind"], "detail": x["detail"], "drop": x["delta"], "lesson": LESSON.get(x["kind"], "")} for x in bad]
    peak_before_loss = max([x["p"] for x in out if x["kind"] != "lost"], default=p0)
    last_p = next((x["p"] for x in reversed(out) if x["kind"] != "lost"), p0)
    without = min(0.95, last_p - sum(m["drop"] for m in moments))
    won = s.exec(select(Opportunity).where(Opportunity.status == OppStatus.WON, Opportunity.kind == o.kind)).all()
    cycle = [(w.closed_at - w.created_at).days for w in won if w.closed_at]
    reason = next((e.detail.replace("Lost — ", "") for e in evs if e.kind == "lost"), "not recorded")
    fix = next((v for k, v in REASON_FIX.items() if k in reason.lower()), None)
    return {"deal": {"id": o.id, "title": o.title, "account": a.name, "account_id": a.id, "value": round(o.est_value), "kind": o.kind.value, "reason": reason, "days": (end - start).days},
            "timeline": out, "p0": round(p0, 3), "peak": round(peak_before_loss, 3), "last": round(last_p, 3), "without": round(without, 3), "moments": moments,
            "fix": fix, "benchmark": {"won_median_days": round(statistics.median(cycle)) if cycle else None, "won_count": len(cycle)}}


# ================================================================== morning briefing
@router.get("/briefing")
def briefing(s: Session = Depends(get_session), p: Principal = Depends(current_principal)) -> dict[str, Any]:
    """Three things this seat should do first today, each one click away."""
    now = state.now
    first = p.name.split()[0]
    hour = datetime.now().hour
    hello = "Good morning" if hour < 12 else "Good afternoon" if hour < 17 else "Good evening"
    acts: list[dict[str, Any]] = []
    if p.role == "partner":
        tickets = s.exec(select(func.count()).select_from(ServiceTicket).where(ServiceTicket.account_id == p.account_id, ServiceTicket.status != "resolved")).one()
        acts.append({"title": f"{tickets} service ticket{'s' if tickets != 1 else ''} in progress", "why": "See what CNL has done on each.", "to": "/app/partner", "kind": "service"})
        acts.append({"title": "Register your next project", "why": "Registered projects are protected from channel clashes.", "to": "/app/partner", "kind": "deal"})
    else:
        accs = _acc_scope(s, p)
        opens = _open(s, accs)
        if p.role == "head":
            reqs = s.exec(select(DealRequest).where(DealRequest.status == "pending", DealRequest.approver_role == "head")).all()
            if reqs:
                big = max(reqs, key=lambda r: r.discount_pct)
                acts.append({"title": f"{len(reqs)} discount request{'s' if len(reqs) != 1 else ''} wait for you", "why": f"Largest asks {big.discount_pct * 100:.1f}% off. Reps are holding partners until you decide.", "to": "/app/dealdesk", "kind": "approve"})
            storm = sorted([o for o in opens if o.escalation_level >= 2], key=lambda o: -o.est_value)
            if storm:
                acts.append({"title": f"₹{sum(o.est_value for o in storm) / 1e7:.1f} Cr of deals are slipping", "why": f"{len(storm)} deals escalated twice. The biggest is {accs[storm[0].account_id].name}.", "to": "/app/weather", "kind": "risk", "value": round(sum(o.est_value for o in storm))})
            conf = s.exec(select(func.count()).select_from(RegistrationConflict).where(RegistrationConflict.status == "open")).one()
            if conf:
                acts.append({"title": f"{conf} channel clash{'es need' if conf != 1 else ' needs'} a ruling", "why": "Two partners are chasing the same project.", "to": "/app/channel", "kind": "conflict"})
        elif p.role == "rep":
            mine = sorted([o for o in opens if o.lead_rep_id == p.rep_id], key=lambda o: -o.score)
            todo = [o for o in mine if o.status in (OppStatus.NEW, OppStatus.ASSIGNED)]
            if todo:
                acts.append({"title": f"Accept {len(todo)} new opportunit{'ies' if len(todo) != 1 else 'y'}", "why": f"Top one: {todo[0].title[:60]} at {accs[todo[0].account_id].name}. The SLA clock is running.", "to": "/app/inbox", "kind": "deal", "value": round(todo[0].est_value)})
            late = [o for o in mine if o.due_by and o.due_by < now]
            if late:
                acts.append({"title": f"{len(late)} deal{'s are' if len(late) != 1 else ' is'} past due", "why": "Each one escalates to your head if nobody moves it.", "to": "/app/inbox", "kind": "risk"})
        elif p.role == "steward":
            claims = s.exec(select(func.count()).select_from(RebateClaim).where(RebateClaim.status == "submitted")).one()
            if claims:
                acts.append({"title": f"Check {claims} rebate claim{'s' if claims != 1 else ''}", "why": "Each is already validated against CNL's own invoices: approve or query.", "to": "/app/rebates", "kind": "approve"})
            unmatched = s.exec(select(func.count()).select_from(SourceRecord).where(SourceRecord.account_id.is_(None))).one()  # type: ignore[union-attr]
            if unmatched:
                acts.append({"title": f"Resolve {unmatched} unmatched ERP record{'s' if unmatched != 1 else ''}", "why": "Unmatched rows hide a partner's true spend across divisions.", "to": "/app/data", "kind": "data"})
        elif p.role == "architect":
            tickets = s.exec(select(func.count()).select_from(ServiceTicket).where(ServiceTicket.status != "resolved")).one()
            if tickets:
                acts.append({"title": f"{tickets} open service ticket{'s' if tickets != 1 else ''}", "why": "A fast fix is the best moment to offer an AMC.", "to": "/app/service", "kind": "service"})
            need = [o for o in opens if len(o.categories or []) >= 2 and not o.solution_id]
            if need:
                acts.append({"title": f"{len(need)} multi-division deals need a solution", "why": f"Biggest: {need[0].title[:60]}.", "to": "/app/solutions", "kind": "deal"})
        if len(acts) < 3:
            f = _fading(limit=1, s=s, p=p)
            if f["items"]:
                x = f["items"][0]
                acts.append({"title": f"Call {x['name']}", "why": f"Fading fast: {x['why'][0] if x['why'] else 'spend is falling'}. ₹{x['at_stake'] / 1e5:.1f} L at stake.", "to": f"/app/accounts/{x['id']}", "kind": "partner", "value": x["at_stake"]})
    acts = acts[:3]
    won7 = s.exec(select(func.sum(Opportunity.closed_value)).where(Opportunity.status == OppStatus.WON, Opportunity.closed_at >= now - timedelta(days=7))).one() or 0
    order = ["First", "Then", "And finally"]
    script = f"{hello}, {first}. " + (f"{len(acts)} things today. " if len(acts) > 1 else "") + " ".join(f"{order[i]}: {a['title']}. {a['why']}" for i, a in enumerate(acts))
    return {"hello": hello, "name": first, "date": now.strftime("%A, %d %B"), "won_7d": round(won7), "actions": acts, "script": script}
