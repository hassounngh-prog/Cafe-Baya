# Owner dashboard surfaces and tab-scoped session

Status: accepted

The Owner dashboard is split into six surfaces — standalone Login, Overview, Catalogue, Stock, History and Worker credentials — and is Owner-only; Workers continue to use their Android devices. The short-lived Owner token is kept in `sessionStorage`, so a refresh in the same tab stays signed in while closing the tab signs out. We chose this over the original single scrolling page and memory-only token because daily work was buried behind six forms and feedback appeared far from the action; the six surfaces keep one-off admin work out of the daily path without adding business rules.

Considered options: keep one page with anchor links (rejected: still one long page and no deep links), `localStorage` (rejected: longer-lived than the security criterion needs), and a Worker browser role (rejected: adds page, visibility and credential rules outside V1).
