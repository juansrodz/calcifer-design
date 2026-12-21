---
'@calcifer-design/ui': minor
---

Three small, optional additions: `Alert` can speak its tone in another language, `ToastRegion` can be picked out by CSS or script, and a `Segmented` option can say its own language. Left out, every component renders as in 0.20.0. No new exports.

- `Alert` takes `toneLabels?: Partial<Record<AlertTone, string>>`, the word it reads for each tone, named as `Timeline`'s `toneLabels`, for an app that is not in English. Left out, a tone keeps `Information`, `Success`, `Warning` or `Error`, and so does one given as `undefined`. A new story, `InSpanish`, shows it.
- `ToastRegion` takes `className` and any `data-*` attribute and writes them onto the element it draws with `role="region"` and the `label` name. They are for selecting that landmark from an app's CSS or script, such as `[data-toast-region='main']`, with no need to watch the DOM for it. `className` is added after the region's own classes. A new story, `Tagged`, shows it.
- `SegmentedOption` takes `lang?: string`, written as that option's button `lang`, so a language picker can show "English" and "Español" each in its own language for assistive technology and the browser. An option without one writes no `lang`. A new story, `OptionsInTheirOwnLanguage`, shows it.
