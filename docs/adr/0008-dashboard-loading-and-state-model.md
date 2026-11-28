# Dashboard loading, state and error model

Status: accepted

Pages are code-split with React Router route-level `lazy` under one Suspense boundary and show page-shaped Astryx skeletons on first load only; refetches keep stale data with a busy indicator. Every view and mutation has explicit idle, loading, success, empty and error states, with busy buttons that stay focusable. Errors must carry the server's specific message — field validation inline via `FieldStatus`, action failures via Toast or Banner — never a generic string or raw status code. An unrecognised URL renders a custom Not Found page with a route back to Overview, while an unrecognised API path returns a real 404 rather than the SPA shell.

Each page also has an informative empty state with a next action, SideNav links prefetch page code on hover or keyboard focus, and sign-out is one click: clear `sessionStorage` and cached page data, then return to Login with a brief success Toast. Only navigation and form clearing are optimistic; Catalogue, stock and credential writes wait for server confirmation.

Considered options: a generic spinner for all pages (rejected: hides layout and feels slower), replacing content with a skeleton on every refetch (rejected: layout flicker), and generic error text such as "Could not create Product." (rejected: hides the actual problem). Optimistic writes to money or stock are excluded; perceived speed must not outrun recorded history.
