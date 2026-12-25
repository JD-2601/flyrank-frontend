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

## Hardening review
| Reviewer point | Response |
|---|---|
| Handle form errors | Code shows "Message not sent" on failure. Not tested |
| Prevent duplicate submissions | Button is disabled while sending. Email count not confirmed |
| Basic spam protection | Hidden honeypot field is in the form |
| Keep email credentials secure | No password or API key in the page. The email address is public on purpose |
| Works on mobile | Tested, passed |

## Known limitations
- Searching my name on Google did not show the site on the first page.
- The new form checks run in the browser only, so they can be bypassed.
- The send-failure message and double-click behaviour are not fully tested.

## Evidence
Form fix: https://github.com/JD-2601/flyrank-frontend/commit/93b221c
