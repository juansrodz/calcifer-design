---
'@calcifer-design/ui': minor
---

Three small additions so an app that is not in English can say its own words. Each is optional, and left out, every component renders as in 0.20.0. No new exports.

- `Alert` takes `words?: Partial<Record<AlertTone, string>>`, the word it reads for each tone. Left out, a tone keeps `Information`, `Success`, `Warning` or `Error`, and so does one given as `undefined`. A new story, `InSpanish`, shows it.
- `ToastRegion` takes `className` and any `data-*` attribute and writes them onto the element it draws with `role="region"` and the `label` name, so an app can tag the landmark without watching the DOM for it. `className` is added after the region's own classes. A new story, `Tagged`, shows it.
- `SegmentedOption` takes `lang?: string`, written as that option's button `lang`, so a language picker can show "English" and "Español" each in its own language. An option without one writes no `lang`. A new story, `OptionsInTheirOwnLanguage`, shows it.
