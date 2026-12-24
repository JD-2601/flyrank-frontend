# Accessibility and performance audit: streaming chat

Page: https://flyrank-frontend-chat-app.vercel.app
Tool: Lighthouse in Chrome DevTools, mobile preset

## Scores
| Category | Before | After |
|---|---|---|
| Performance | 92 | 82 |
| Accessibility | 98 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |

## Changes
- Added a main landmark (the one failing accessibility check).
- Focus now returns to the message box after pressing Stop.
- Already in place: replies are announced with aria-live="polite", and Stop is a real button.

## Keyboard test
Passed: chose a suggestion, stopped a reply and returned to the message box without a mouse.

## Known gaps
- Performance is above the 80 minimum but below the 90 target. Runs after the change scored 83 and 82. In the last run: FCP 0.8 s, LCP 0.8 s, CLS 0, TBT 340 ms, Speed Index 15.6 s. I suspect Speed Index was distorted by screen capture on my laptop, but I have not confirmed it.
- WAVE is not verified. The online version could not load the app (it showed an error page), and I did not run the browser extension.

## Screenshots
Before:
![Before](audit/before.png)

After:
![After](audit/after.png)
