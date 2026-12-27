# Capstone: meta tag checker chat

- Live: https://flyrank-frontend-chat-app.vercel.app
- Code and setup: https://github.com/JD-2601/flyrank-frontend/tree/main/projects/chat-app

## Brief
People shipping their own sites often miss meta tags, so shared links look broken. This app checks a page and explains how to fix what failed. I chose it because I had to fix these tags on my own portfolio.

## AI integration
Gemini decides when to call the getPageMeta tool, reads its structured result and suggests fixes. The system prompt is in src/lib/chat-config.ts. It tells the model to use only the tool result, so it does not guess a page's tags.

## Testing and audit
- Vitest tests, statement coverage: 72.14%
- PageSpeed mobile: Performance 92, Accessibility 100
- Accessibility was checked with Lighthouse (which uses axe rules) and a keyboard test. WAVE was not verified.
- Improvement from the audit: added a main landmark (Accessibility 98 to 100). Details in AUDIT.md.

## Deployment checklist (signed: Jahnavi Dayalani)
- [x] Deployed on Vercel from main
- [x] API key stored only in Vercel environment variables
- [x] Rate limit, input caps and 30 second maxDuration
- [x] Errors shown to the user (blocked address, not HTML, unknown site)

## Failure, monitoring and rollback
Tool errors show a card with a next step. Reply errors show a Try again button. Logs are in the Vercel dashboard. To roll back, use Instant Rollback in Vercel or revert the commit and push.

## Reflection
Hardest: finding the right settings in devtools and vercel, since everything was new to me.

Differently: write down test results as i go, and not at the end

Surprise: lighthouse performance scores
