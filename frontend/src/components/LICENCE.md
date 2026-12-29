# Icons and part pictures

## Icons

Most icons are our own drawings, and so are all the car parts in `partDrawings.ts`. These have the same shapes as icons of [Lucide](https://lucide.dev/), and some of them began in [Feather](https://feathericons.com/). We changed the thickness of most lines.

| Our icon             | Lucide           | Where                                                                 |
| -------------------- | ---------------- | --------------------------------------------------------------------- |
| `ShieldCheckIcon`    | `shield-check`   | `Icons.tsx`, and the saved report card in `../lib/reportCard/draw.ts` |
| `ShieldAlertIcon`    | `shield-alert`   | The same two files                                                    |
| `BoltIcon`           | `zap`            | `Icons.tsx`                                                           |
| `LeafIcon`           | `leaf`           | `Icons.tsx`                                                           |
| `CalendarCheckIcon`  | `calendar-check` | `Icons.tsx`                                                           |
| `WrenchIcon`         | `wrench`         | `Icons.tsx`                                                           |
| `CopyIcon`           | `copy`           | `Icons.tsx`                                                           |
| `CheckIcon`          | `check`          | `Icons.tsx`                                                           |
| `ChevronDownIcon`    | `chevron-down`   | `Icons.tsx`                                                           |
| `PlusIcon`           | `plus`           | `Icons.tsx`                                                           |
| `CloseIcon`          | `x`              | `DetailsDialog.tsx`                                                   |
| The sun and the moon | `sun`, `moon`    | `ThemeToggle.tsx`                                                     |

## Part pictures

These are still pictures of our own 3D drawings in `car3d/examples/`, for a browser that cannot show 3D: `car3d/examples/disc.webp`, `car3d/examples/tyre.webp`, `car3d/examples/spring.webp` and `car3d/examples/bush.webp`.

A new source here also needs a line in the [credits](../lib/credits/credits.ts) that the site shows.

## The licences of Lucide and Feather

The site serves this text in `public/licences.txt`. `credits.test.ts` keeps the two the same.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
