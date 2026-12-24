# Where it breaks: portfolio

Site: https://flyrank-frontend-portfolio.vercel.app

## Fixed
| What broke | Fix | Retest |
|---|---|---|
| abc@abc was accepted and emailed | Require a full email address | Blocked |
| Spaces-only name and message were sent | Reject blank text | Blocked |
| No description or share preview | Added meta tags and preview image | Preview shows, 0 errors on opengraph.xyz |

## Passed
- Empty form and an email containing spaces were blocked.
- Phone layout and links worked.
- PageSpeed mobile: 100 Performance, 100 Accessibility, 100 Best Practices, 100 SEO.

## Known limitations
- Searching my name on Google did not show the site on the first page.
- The new form checks run in the browser only, so they can be bypassed.
- Double-click submit: the button is disabled while sending, but I did not confirm how many emails arrived.

## Evidence
Form fix: https://github.com/JD-2601/flyrank-frontend/commit/93b221c
