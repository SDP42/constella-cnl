"""Ground truth: what Creative Newtech has disclosed in public, with a source for every fact.

Everything in this module comes from CNL's investor presentation (Q1 FY26), its exchange filings and media
releases, or press reports of those filings. Each fact carries the id of the source it came from. Nothing here is
deal-level CRM data: CNL does not publish customer invoices, and the prototype does not pretend to have them.

Three kinds of data meet in Constella, and every screen labels which one it is showing:
  * ``public``     a fact from a filing, investor deck or report of a filing (this module)
  * ``synthetic``  the 600-partner transaction network, calibrated to the public segment mix
  * ``hypothesis`` a play Constella proposes from the public facts (a BOM, an attach, an annuity). Not a disclosed order.

What is not public, and is therefore marked as an assumption: which ERP CNL runs, its internal dashboards and any
customer-level revenue. The connector layer supports the systems Indian distributors of CNL's size commonly run, and
the one source that is certain for any company of CNL's turnover: the GST e-invoice (IRN) every B2B invoice must carry.
"""

from __future__ import annotations

from typing import Any

# ── sources ──────────────────────────────────────────────────────────────────────────────────────────────
SOURCES: dict[str, dict[str, Any]] = {
    "deck_q1fy26": {"title": "Result Update Presentation, Q1 FY2025-26", "publisher": "Creative Newtech Ltd (investor deck)",
                    "date": "2025-08-06", "kind": "investor_deck",
                    "url": "https://creativenewtech.com/wp-content/uploads/2025/09/CREATIVE_InvestorsPresentationQ1FY26.pdf"},
    "bsnl_awo": {"title": "Creative Newtech consortium wins Rs 31.95 billion BharatNet order for Odisha", "publisher": "Indian Infrastructure",
                 "date": "2026-06-09", "kind": "press_on_filing",
                 "url": "https://indianinfrastructure.com/2026/06/09/creative-newtech-consortium-wins-rs-31-95-billion-bharatnet-order-for-odisha/"},
    "bsnl_scanx": {"title": "Creative Newtech wins ₹3,194.83 crore BSNL order for Odisha BharatNet", "publisher": "ScanX",
                   "date": "2026-06-08", "kind": "press_on_filing",
                   "url": "https://scanx.trade/stock-market-news/companies/creative-newtech-secures-3-194-83-crore-bsnl-order-for-odisha-bharatnet-project/42296216"},
    "fci_order": {"title": "Creative Newtech wins Rs 35.89 crore smart warehousing project", "publisher": "HDFC Sky",
                  "date": "2026-05-13", "kind": "press_on_filing",
                  "url": "https://hdfcsky.com/news/creative-newtech-wins-rs-35-89-crore-smart-warehousing-project"},
    "fci_sahi": {"title": "Creative Newtech wins ₹35.89 crore smart warehousing contract from FCI across 150 depots", "publisher": "Sahi",
                 "date": "2026-05-13", "kind": "press_on_filing",
                 "url": "https://www.sahi.com/news/creative-newtech-wins-35-89-crore-smart-warehousing-contract-from-fci-across-150-depots-4586-PE1_COR"},
    "matrix_release": {"title": "Media release: exclusive pan-India distribution partnership with Matrix Comsec", "publisher": "Creative Newtech Ltd (NSE filing)",
                       "date": "2025-11-03", "kind": "exchange_filing",
                       "url": "https://nsearchives.nseindia.com/corporate/CREATIVE_03112025134912_Media_Release_CNL_Matrix.pdf"},
    "infinova_board": {"title": "Creative Newtech board approves acquisition of Infinova (India)", "publisher": "M&A Critique",
                       "date": "2026-07-13", "kind": "press_on_filing",
                       "url": "https://mnacritique.mergersindia.com/news/creative-newtech-board-approves-acquisition-of-infinova-india/"},
    "zicom_board": {"title": "Creative Newtech Limited approves ₹50.50 crore Zicom SaaS deal", "publisher": "Multibagg",
                    "date": "2026-11-01", "kind": "press_on_filing",
                    "url": "https://www.multibagg.ai/market-pulse/articles/creative-newtech-zicom-acquisition-cmw26j9nt000s2mtkhe4epwri"},
    "jupiter_release": {"title": "Media release: distribution partnership with Jupiter Electric Mobility", "publisher": "Creative Newtech Ltd",
                        "date": "2026-08-27", "kind": "exchange_filing",
                        "url": "https://creativenewtech.com/wp-content/uploads/2026/08/CNL_Jupiter-Media-Release.pdf"},
    "h1fy27": {"title": "Creative Newtech wins ₹3,195 crore BSNL order; H1 PAT jumps 35%", "publisher": "Whalesbook",
               "date": "2026-11-12", "kind": "press_on_filing",
               "url": "https://www.whalesbook.com/corporate-news/English/industrial-goodsservices/Creative-Newtech-Wins-3195-Crore-BSNL-Order-H1-PAT-Jumps-35percent/6ae94163c6c6dccbb90fba18"},
    "wozoyo_launch": {"title": "Creative Newtech launches WOZOYO global consumer technology brand", "publisher": "ScanX",
                      "date": "2026-01-01", "kind": "press_on_filing",
                      "url": "https://scanx.trade/stock-market-news/companies/creative-newtech-launches-wozoyo-global-consumer-technology-brand/43062810"},
}

# ── company profile and financials (₹ crore) ──────────────────────────────────────────────────────────────
PROFILE: dict[str, Any] = {
    "name": "Creative Newtech Limited", "formerly": "Creative Peripherals & Distribution Ltd", "listing": "NSE: CREATIVE",
    "facts": [
        {"label": "Channel partners", "value": "10,000+", "src": "deck_q1fy26"},
        {"label": "Brands", "value": "25+", "src": "deck_q1fy26"},
        {"label": "Products", "value": "5,000+", "src": "deck_q1fy26"},
        {"label": "Branches in India", "value": "31+", "src": "deck_q1fy26"},
        {"label": "Workforce", "value": "350+", "src": "deck_q1fy26"},
        {"label": "Honeywell licence", "value": "38 countries", "src": "deck_q1fy26"},
    ],
    "channels": ["General trade", "Online", "Retail", "Corporate", "D2C", "E-commerce", "Quick-commerce"],
    "subsidiaries": [{"name": "Secure Connection Ltd", "where": "Hong Kong", "role": "Honeywell licensing and WOZOYO brand", "src": "deck_q1fy26"}],
}

FINANCIALS: dict[str, Any] = {
    "unit": "₹ crore, consolidated",
    "annual": {  # total income, EBITDA, PAT
        "years": ["FY19", "FY20", "FY21", "FY22", "FY23", "FY24", "FY25"],
        "income": [370.70, 459.10, 526.30, 947.80, 1402.30, 1740.90, 1801.47],
        "ebitda": [13.32, 16.82, 18.73, 32.62, 45.12, 69.22, 72.86],
        "pat": [5.85, 7.78, 9.38, 19.25, 27.25, 48.25, 53.11],
        "src": "deck_q1fy26",
    },
    "fy25": {"revenue_ops": 1774.48, "ebitda": 72.86, "ebitda_margin": 0.0404, "pat": 53.11, "src": "deck_q1fy26"},
    "q1fy26": {"revenue_ops": 392.96, "total_income": 397.19, "ebitda": 15.11, "pat": 10.18, "src": "deck_q1fy26"},
    "h1fy27": {"pat": 39.47, "pat_growth": 0.3549, "src": "h1fy27"},
    "quarters": {
        "labels": ["Q2 FY24", "Q3 FY24", "Q4 FY24", "Q1 FY25", "Q2 FY25", "Q3 FY25", "Q4 FY25", "Q1 FY26"],
        "EB": [303.84, 382.09, 171.27, 174.51, 288.08, 486.70, 256.66, 258.89],
        "FMSG": [60.37, 71.96, 75.10, 69.09, 74.43, 131.85, 109.99, 98.48],
        "FMCT": [65.39, 56.71, 57.72, 57.21, 48.61, 40.26, 35.96, 35.43],
        "FMEG": [0.22, 0.05, 0.06, 0.19, 0.30, 0.24, 0.38, 0.16],
        "src": "deck_q1fy26",
    },
    "segments": {  # yearly segment revenue as reported
        "FY24": {"EB": 1211.88, "FMSG": 256.56, "FMCT": 243.80, "FMEG": 0.87},
        "FY25": {"EB": 1205.95, "FMSG": 385.36, "FMCT": 182.04, "FMEG": 1.12},
        "src": "deck_q1fy26",
    },
}

SEGMENT_NAMES = {"EB": "Enterprise Business", "FMSG": "Fast Moving Social-Media Gadgets", "FMCT": "Fast Moving Consumer Technology",
                 "FMEG": "Fast Moving Electronics Goods"}

# How the prototype's five divisions map onto the four reported segments.
DIVISION_MAP = [
    {"division": "EB", "segment": "EB", "note": "Same segment as reported."},
    {"division": "FMSG", "segment": "FMSG", "note": "Same segment as reported."},
    {"division": "FMCT", "segment": "FMCT", "note": "Reported FMEG (0.06% of FY25 revenue) is folded in here."},
    {"division": "HON", "segment": "across segments", "note": "Honeywell licensing (Secure Connection Ltd) and WOZOYO. Filings report these inside the product segments; the prototype pulls them out because licensing is CNL's highest-margin line."},
    {"division": "SVC", "segment": "not reported", "note": "Proposed annuity line (AMC, subscriptions, SaaS). The FCI order's 3-year AMC and the Zicom SaaS acquisition are the first public steps in this direction."},
]

# ── named companies ──────────────────────────────────────────────────────────────────────────────────────
# role: customer | channel | principal | licensor | corporate
# Each play is a Constella hypothesis: categories from the catalogue, quantities as stated assumptions.
ENTITIES: list[dict[str, Any]] = [
    {
        "id": "bsnl", "name": "Bharat Sanchar Nigam Limited", "short": "BSNL", "role": "customer", "sector": "Government telecom",
        "aliases": ["BSNL", "Bharat Sanchar Nigam Ltd", "BSNL Odisha Circle", "B.S.N.L.", "Bharat Sanchar Nigam Limited (Digital Bharat Nidhi)"],
        "summary": "Advance Work Order to a CNL-led consortium for the BharatNet middle-mile network in Odisha, issued by BSNL for Digital Bharat Nidhi (Department of Telecommunications).",
        "divisions": ["EB", "HON", "SVC"], "headline_value_cr": 3194.83, "value_label": "Consortium order value",
        "events": [
            {"date": "2026-06-08", "title": "Advance Work Order: BharatNet middle mile, Odisha", "value_cr": 3194.83,
             "detail": "Design, supply, construction, installation, upgrade, and operation & maintenance; about 3 years, subject to definitive agreements and route-wise work orders.", "src": "bsnl_scanx"},
            {"date": "2026-06-09", "title": "Consortium order confirmed in trade press", "value_cr": 3194.83, "detail": "Total value for the consortium of about ₹3,194.83 crore.", "src": "bsnl_awo"},
        ],
        "plays": [
            {"title": "Passive layer for middle-mile POPs", "categories": [["structured_cabling", 1200], ["connectivity", 9000]],
             "why": "Every block-level POP needs racks, patching and connectivity. Honeywell passive cabling is CNL's own licensed line (CNL expanded its Honeywell agreement to passive cabling), so the margin stays in-house."},
            {"title": "Site security at POPs", "categories": [["surveillance", 300]],
             "why": "Unmanned telecom shelters need cameras. Infinova (being acquired) gives CNL its own surveillance brand."},
            {"title": "O&M annuity", "categories": [["cabling_certification", 1200]],
             "why": "The order already includes O&M. Annual cabling certification per POP turns a one-off supply into recurring revenue."},
        ],
        "sources_feed": ["exchange", "tenders", "einvoice", "press"],
    },
    {
        "id": "fci", "name": "Food Corporation of India", "short": "FCI", "role": "customer", "sector": "Government food logistics",
        "aliases": ["FCI", "Food Corporation Of India", "F.C.I.", "FCI Regional Office", "Food Corpn of India"],
        "summary": "Smart warehousing order across 150 depots: IoT infrastructure, surveillance and AI-enabled monitoring, under the government's supply-chain modernisation initiative.",
        "divisions": ["EB", "SVC"], "headline_value_cr": 35.89, "value_label": "Order value",
        "events": [
            {"date": "2026-05-13", "title": "Smart warehousing order, 150 depots", "value_cr": 35.89,
             "detail": "IoT-based infrastructure, surveillance systems and AI-enabled monitoring. Reported as 180 days to complete plus 3 years of AMC support (single source).", "src": "fci_sahi"},
            {"date": "2026-05-13", "title": "Order reported", "value_cr": 35.89, "detail": "Exchange disclosure reported in the press.", "src": "fci_order"},
        ],
        "plays": [
            {"title": "Fire & life safety in the same depots", "categories": [["fire_safety", 150]],
             "why": "Food-grain depots are high fire-risk; the crew is already on site for the IoT install."},
            {"title": "Depot networking", "categories": [["connectivity", 1500], ["structured_cabling", 150]],
             "why": "Cameras and sensors need a cabled backbone in each depot."},
            {"title": "AMC beyond year 3", "categories": [["display_amc", 150]],
             "why": "The order carries a 3-year AMC. Renewal and expansion of the AMC is the annuity tail."},
        ],
        "sources_feed": ["exchange", "tenders", "einvoice", "press"],
    },
    {
        "id": "reliance_retail", "name": "Reliance Retail Ltd", "short": "Reliance Retail", "role": "channel", "sector": "Organised retail",
        "aliases": ["Reliance Retail", "Reliance Digital", "RELIANCE RETAIL LIMITED", "Reliance Retail Ltd - Digital", "RRL"],
        "summary": "Tie-up with Reliance Retail for home appliances; CNL was named Reliance Digital's 'Best Fulfillment Partner'.",
        "divisions": ["HON", "FMCT", "SVC"], "headline_value_cr": None, "value_label": "Value not disclosed",
        "events": [
            {"date": None, "title": "Reliance Digital 'Best Fulfillment Partner'", "value_cr": None, "detail": "Milestone listed in CNL's journey slide.", "src": "deck_q1fy26"},
            {"date": None, "title": "Tie-up with Reliance Retail for home appliances", "value_cr": None, "detail": "Milestone listed in CNL's journey slide.", "src": "deck_q1fy26"},
        ],
        "plays": [
            {"title": "Purifier + filter subscription in store", "categories": [["air_purifier", 2000], ["filter_subscription", 2000]],
             "why": "Every purifier sold is a filter every six months. Bundling the subscription at the counter is annuity CNL books, not the retailer."},
            {"title": "Honeywell home audio range", "categories": [["home_audio", 1500]],
             "why": "CNL added home audio to its Honeywell portfolio; large-format retail is its natural shelf."},
        ],
        "sources_feed": ["einvoice", "erp", "brand"],
    },
    {
        "id": "quick_commerce", "name": "Quick-commerce platforms (Zepto, Swiggy Instamart, Blinkit)", "short": "Quick-commerce", "role": "channel", "sector": "Quick-commerce",
        "aliases": ["Zepto", "Swiggy Instamart", "Blinkit", "Instamart", "Grofers (Blinkit)", "Kiranakart Technologies (Zepto)"],
        "summary": "CNL's air purifiers, home audio and connectivity cables are listed on Zepto, Swiggy Instamart and Blinkit, as well as the large e-commerce marketplaces.",
        "divisions": ["HON", "FMCT"], "headline_value_cr": None, "value_label": "Value not disclosed",
        "events": [
            {"date": "2025-08-06", "title": "Products live on quick-commerce", "value_cr": None, "detail": "Named in the Chairman's comment for Q1 FY26.", "src": "deck_q1fy26"},
        ],
        "plays": [
            {"title": "Fast-moving Honeywell accessories", "categories": [["connectivity", 20000]],
             "why": "Cables and hubs are impulse buys with 22% modelled margin and a 25-day cycle: CNL's Quadrant 1."},
        ],
        "sources_feed": ["marketplace", "einvoice"],
    },
    {
        "id": "trigon", "name": "Trigon LLC (Al Ghurair Group)", "short": "Trigon", "role": "channel", "sector": "International distribution (UAE)",
        "aliases": ["Trigon LLC", "Trigon", "Al Ghurair Group - Trigon", "TRIGON L.L.C"],
        "summary": "Agreement with Trigon LLC (Al Ghurair Group) in the UAE for Honeywell products, part of CNL's 38-country Honeywell licence.",
        "divisions": ["HON"], "headline_value_cr": None, "value_label": "Value not disclosed",
        "events": [
            {"date": None, "title": "UAE agreement for Honeywell products", "value_cr": None, "detail": "Milestone listed in CNL's journey slide.", "src": "deck_q1fy26"},
        ],
        "plays": [
            {"title": "Air purifiers for the Gulf", "categories": [["air_purifier", 3000], ["filter_subscription", 3000]],
             "why": "CNL holds a Honeywell air-purifier licence across 10 countries; dust-heavy markets replace filters more often."},
        ],
        "sources_feed": ["erp", "brand"],
    },
    {
        "id": "honeywell", "name": "Honeywell", "short": "Honeywell", "role": "licensor", "sector": "Brand licensor",
        "aliases": ["Honeywell", "Honeywell International", "HON", "Honeywell (licensed)", "Honeywell Intl Inc"],
        "summary": "CNL is Honeywell's exclusive trademark licensee across 38 countries (South & South-East Asia, Middle East, Africa) for laptop/phone/TV enhancement products, audio, air purifiers and structured cabling. Licensed for contract manufacturing.",
        "divisions": ["HON", "SVC"], "headline_value_cr": None, "value_label": "Licence: 38 countries",
        "events": [
            {"date": None, "title": "Exclusive licence expanded to 38 countries", "value_cr": None, "detail": "APAC, Middle East and Africa.", "src": "deck_q1fy26"},
            {"date": None, "title": "Air-purifier licence across 10 countries", "value_cr": None, "detail": "Signed licensing agreement for Honeywell air purifiers.", "src": "deck_q1fy26"},
            {"date": None, "title": "Agreement extended to passive cabling", "value_cr": None, "detail": "Structured cabling and connectivity added.", "src": "deck_q1fy26"},
            {"date": "2025-08-06", "title": "Q1 FY26: margins helped by Honeywell", "value_cr": None, "detail": "Management credits higher contribution from Honeywell for margin growth.", "src": "deck_q1fy26"},
        ],
        "plays": [
            {"title": "Certification as a service on every cabling sale", "categories": [["cabling_certification", 400]],
             "why": "Licensed cabling sold without certification leaves the warranty-backed annuity on the table."},
        ],
        "sources_feed": ["brand", "exchange", "erp"],
    },
    {
        "id": "cyberpower", "name": "CyberPowerPC / Creative Ecommerce Ventures", "short": "CyberPowerPC", "role": "licensor", "sector": "Gaming PCs (licence + JV)",
        "aliases": ["CyberPowerPC", "Cyberpower Inc", "Creative Ecommerce Ventures", "iBuyPower", "CyberPower PC"],
        "summary": "Brand licensing agreement with Cyberpower Inc.; Creative Ecommerce Ventures is a joint venture of CNL, CyberPower PC and iBuyPower for custom and pre-built gaming PCs.",
        "divisions": ["FMCT"], "headline_value_cr": None, "value_label": "Licence + JV",
        "events": [
            {"date": None, "title": "Brand licensing agreement with Cyberpower Inc.", "value_cr": None, "detail": "Second licence alongside Honeywell.", "src": "deck_q1fy26"},
            {"date": None, "title": "Creative Ecommerce Ventures JV", "value_cr": None, "detail": "CNL, CyberPower PC and iBuyPower.", "src": "deck_q1fy26"},
        ],
        "plays": [
            {"title": "Gaming PC + extended warranty", "categories": [["gaming_pc", 200], ["extended_warranty", 200]],
             "why": "A ₹1.3 lakh PC with a 48%-margin warranty attach."},
        ],
        "sources_feed": ["erp", "marketplace"],
    },
    {
        "id": "matrix", "name": "Matrix Comsec", "short": "Matrix", "role": "principal", "sector": "Security & telecom (Make in India)",
        "aliases": ["Matrix Comsec Pvt Ltd", "Matrix", "MATRIX COMSEC PRIVATE LIMITED", "Matrix Comsec"],
        "summary": "Exclusive pan-India distribution partnership: CNL takes Matrix's video surveillance, access control and telecom range through its channel network.",
        "divisions": ["EB"], "headline_value_cr": None, "value_label": "Exclusive, pan-India",
        "events": [{"date": "2025-11-03", "title": "Exclusive pan-India distribution partnership", "value_cr": None, "detail": "Announced by media release to the exchange.", "src": "matrix_release"}],
        "plays": [{"title": "Surveillance for government depots and POPs", "categories": [["surveillance", 500]], "why": "Feeds directly into the FCI and BSNL programmes."}],
        "sources_feed": ["exchange", "brand"],
    },
    {
        "id": "infinova", "name": "Infinova (India) Pvt Ltd", "short": "Infinova", "role": "corporate", "sector": "Surveillance (acquisition)",
        "aliases": ["Infinova India", "Infinova (India) Private Limited", "Infinova"],
        "summary": "Board approved acquiring 100% of Infinova (India) for up to USD 4 million: operations, exclusive brand rights, technical team and an assembly/manufacturing facility, towards a Make-in-India surveillance platform.",
        "divisions": ["EB"], "headline_value_cr": None, "value_label": "Up to USD 4 million",
        "events": [{"date": "2026-07-13", "title": "Board approves 100% acquisition", "value_cr": None, "detail": "Up to USD 4 million.", "src": "infinova_board"}],
        "plays": [{"title": "Own-brand surveillance margin", "categories": [["surveillance", 300]], "why": "Owning the brand moves surveillance towards licensing-level margin."}],
        "sources_feed": ["exchange", "press"],
    },
    {
        "id": "zicom", "name": "Zicom SaaS", "short": "Zicom SaaS", "role": "corporate", "sector": "Security-as-a-service (acquisition)",
        "aliases": ["Zicom SaaS Pvt Ltd", "Zicom", "ZICOM SAAS"],
        "summary": "Board approved acquiring 100% of Zicom SaaS at an enterprise value of about ₹50.50 crore (₹25 crore cash, ₹25.50 crore share swap), to move from supplying equipment to integrated security services.",
        "divisions": ["SVC", "EB"], "headline_value_cr": 50.50, "value_label": "Enterprise value",
        "events": [{"date": "2026-11-01", "title": "Board approves acquisition", "value_cr": 50.50, "detail": "₹25 crore cash + ₹25.50 crore share swap.", "src": "zicom_board"}],
        "plays": [{"title": "Monitoring subscriptions on installed cameras", "categories": [["device_as_a_service", 1000]],
                   "why": "Every camera CNL ships can carry a monthly monitoring fee: PS1's 'annuity revenue' in its purest form."}],
        "sources_feed": ["exchange", "press"],
    },
    {
        "id": "jupiter", "name": "Jupiter Electric Mobility", "short": "Jupiter EM", "role": "principal", "sector": "Drones",
        "aliases": ["Jupiter Electric Mobility Pvt Ltd", "Jupiter EM", "Jupiter Electric Mobility"],
        "summary": "Distribution partnership to expand CNL's drone offerings.",
        "divisions": ["FMSG"], "headline_value_cr": None, "value_label": "Value not disclosed",
        "events": [{"date": "2026-08-27", "title": "Drone distribution partnership", "value_cr": None, "detail": "Media release.", "src": "jupiter_release"}],
        "plays": [{"title": "Drone kits for STEM labs", "categories": [["drone_kits", 120]], "why": "Pairs with Smart Classroom deals already in the pipeline."}],
        "sources_feed": ["exchange", "brand"],
    },
    {
        "id": "wozoyo", "name": "WOZOYO (Secure Connection Ltd)", "short": "WOZOYO", "role": "corporate", "sector": "Own consumer-tech brand",
        "aliases": ["WOZOYO", "Wozoyo", "Secure Connection Ltd", "Secure Connection Limited (HK)"],
        "summary": "CNL's own global consumer-technology brand, under its Hong Kong subsidiary Secure Connection Ltd.",
        "divisions": ["HON"], "headline_value_cr": None, "value_label": "Own brand",
        "events": [{"date": None, "title": "WOZOYO launched as a global consumer-tech brand", "value_cr": None, "detail": "Under Secure Connection Ltd.", "src": "wozoyo_launch"}],
        "plays": [{"title": "Own-brand essentials", "categories": [["wozoyo_accessories", 5000]], "why": "Highest modelled margin in the catalogue (28%)."}],
        "sources_feed": ["marketplace", "erp"],
    },
]

# brand principals named in the Q1 FY26 deck, by reported segment (for the brand wall; detail lives in the catalogue)
BRANDS: dict[str, list[str]] = {
    "EB": ["Samsung", "ViewSonic", "AOC", "Polycab", "Microsoft (sub-distribution, MH & GJ)", "Epson (business partner)", "InVue", "MSI", "Philips Digital Signage (TPV)"],
    "FMSG": ["Fujifilm Instax", "Lexar", "Cricut", "Olympus", "ZEISS", "Insta360", "Hama", "Edelkrone", "Aabo Ring", "GoPro"],
    "FMCT": ["Cooler Master", "Thermaltake", "PNY", "pTron (Palred)", "Ruark Audio", "Hyperice", "Panasonic (audio)", "iBall (exclusive, MP & Vidarbha)", "Colorful", "BaByliss"],
    "Licensed": ["Honeywell", "CyberPowerPC", "WOZOYO (own)"],
    "New (FY26-27)": ["Matrix Comsec", "ZION", "LENCO", "Infinova", "Jupiter Electric Mobility"],
}

# ── data sources: what feeds Constella, and how certain we are that CNL has it ─────────────────────────────
# status: verified (public, Constella reads it today) | mandated (CNL must have it by law) | assumed (likely; confirm with CNL IT)
CONNECTORS: list[dict[str, Any]] = [
    {"id": "exchange", "name": "NSE / BSE corporate filings", "group": "Public", "status": "verified",
     "method": "Corporate-announcement feed for symbol CREATIVE; PDF text extracted with PyMuPDF; values parsed by pattern (₹ … crore, order, awarded by …).",
     "cadence": "Event-driven, polled every 15 min", "entities": ["order", "acquisition", "results"], "native": "nse_announcement"},
    {"id": "decks", "name": "Investor presentations", "group": "Public", "status": "verified",
     "method": "Quarterly deck parsed page by page: segment revenue, brand list, channel counts.",
     "cadence": "Quarterly", "entities": ["segment revenue", "brands", "footprint"], "native": "deck_table"},
    {"id": "press", "name": "News reports of filings", "group": "Public", "status": "verified",
     "method": "RSS + search, de-duplicated against the filing it reports; a fact needs a filing or two independent reports.",
     "cadence": "Daily", "entities": ["order detail", "timelines"], "native": "press"},
    {"id": "tenders", "name": "Government e-procurement (CPPP, GeM)", "group": "Public", "status": "verified",
     "method": "Award-of-contract notices filtered by bidder name and CNL's consortium partners; tender scope gives the BOM categories.",
     "cadence": "Daily", "entities": ["tender", "award", "scope"], "native": "tender_award"},
    {"id": "einvoice", "name": "GST e-invoice (IRN) via GSP", "group": "Statutory", "status": "mandated",
     "method": "Every B2B invoice above the ₹5 crore turnover threshold carries an IRN. A GST Suvidha Provider API returns the signed JSON; buyer GSTIN gives an exact match to the golden record whatever ERP raised the invoice.",
     "cadence": "Near real time", "entities": ["invoice", "line items (HSN)", "buyer GSTIN"], "native": "einvoice"},
    {"id": "ewaybill", "name": "E-way bills", "group": "Statutory", "status": "mandated",
     "method": "Movement of goods above ₹50,000; ship-to PIN codes place deliveries on the site twin.",
     "cadence": "Near real time", "entities": ["shipment", "ship-to PIN"], "native": "ewaybill"},
    {"id": "erp", "name": "Division ERPs (SAP Business One, Tally Prime, Zoho Books, Excel)", "group": "CNL internal", "status": "assumed",
     "method": "CNL has not disclosed its ERP. Constella ships adapters for the four systems Indian distributors of this size most often run: SAP B1 Service Layer, Tally ODBC/XML, Zoho REST, sheet upload. Headers are auto-mapped (see Connect).",
     "cadence": "Nightly, or on demand", "entities": ["customer master", "invoices", "credit"], "native": "erp_ledger"},
    {"id": "marketplace", "name": "Marketplace & quick-commerce seller data", "group": "Channel", "status": "assumed",
     "method": "Amazon SP-API settlement and sales reports; Flipkart, Blinkit, Zepto and Instamart seller-portal exports. CNL lists products on these platforms (Q1 FY26 deck); the seller account exports are assumed.",
     "cadence": "Daily", "entities": ["sell-out", "SKU velocity", "returns"], "native": "marketplace"},
    {"id": "brand", "name": "Brand-principal portals", "group": "Channel", "status": "assumed",
     "method": "Royalty and sell-out reports to licensors (Honeywell, CyberPowerPC) and price lists, schemes and MDF from principals.",
     "cadence": "Monthly", "entities": ["royalty", "schemes", "price list"], "native": "brand_report"},
    {"id": "crm", "name": "WhatsApp Business, calls, visits", "group": "CNL internal", "status": "assumed",
     "method": "Meta Cloud API webhook and CRM notes, read for intent (see Connect).",
     "cadence": "Real time", "entities": ["intent signal"], "native": "whatsapp"},
]
