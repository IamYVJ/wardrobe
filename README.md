# wardrobe

A private, typographic wardrobe catalogue that runs as a static site on GitHub Pages.

- Add pieces with or without a photo, and tag them by type, brand, colour, occasion, season and your own tags.
- Search and filter by any tag.
- **Everything stays on the device.** Items and photos are saved in the browser's IndexedDB. Nothing is uploaded.
- **Snap** takes a photo and suggests tags automatically, on the device:
  - colour is read from the photo's pixels;
  - type, occasion and season come from [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32), an image model that runs in the browser through [Transformers.js](https://huggingface.co/docs/transformers.js). The model (~150 MB) downloads once from Hugging Face and is cached by the browser. The photo itself is never sent anywhere.
- **Remove background** cuts the piece out of its photo with [BiRefNet lite](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX) (MIT), also on the device. It downloads once (about 115 MB with WebGPU, 225 MB without). The original is kept so it can be restored.
- **Status**: laundry, repair, donate or wishlist. Wishlist pieces are left out of stats.
- **Wear log**: "Wore today" on a piece or an outfit. Sort by most worn, least worn, never worn or recently worn.
- **Price and cost per wear**, in a currency you choose on the Stats page.
- **Today**: outfit ideas for today's weather. Tap *Use my location* once; the rounded location is sent to [Open-Meteo](https://open-meteo.com/) (free, no key) for the forecast, and nothing from the wardrobe is. Filter by occasion, shuffle, wear or save an idea.
- **Shop your closet**: outfits built around pieces you haven't worn in a month, two, three or six months, optionally only ones that suit today's weather.
- **Outfits**: combine pieces, tag by occasion and season, log or plan them.
- **Calendar**: plan outfits for future days or record what you wore. A day marked worn counts towards each piece's wears.
- **Trips**: packing lists from pieces and outfits, plus anything else, ticked off as you pack.
- **Stats**: breakdown by type, colour, brand, occasion and season; most worn; best cost per wear; paid for but never worn.
- Export and import a backup file with everything in it, since clearing browser data erases the wardrobe.
- Works offline and can be added to the home screen.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `style.css` | Page and design |
| `js/app.js` | Pieces grid, filters, piece editor, backup, routing |
| `js/store.js` | In-memory data and the writes that keep wears, calendar, outfits and trips in step |
| `js/db.js` | On-device storage (IndexedDB) |
| `js/util.js` | DOM, date and currency helpers |
| `js/sheet.js` | Shared dialog and piece picker |
| `js/views/*.js` | Today, Outfits, Calendar, Trips, Stats and Settings |
| `js/weather.js` | Forecast from Open-Meteo and what it means for clothes |
| `js/suggest.js` | Puts pieces together into outfit ideas |
| `js/cutout.js`, `js/cutout-worker.js` | Background removal |
| `js/image.js` | Shrinks photos before saving |
| `js/tagger.js` | On-device tag suggestions |
| `js/vocab.js` | The tag lists. Edit these to change the chips |
| `sw.js` | Offline cache. Bump `VERSION` after changing any file |

## Run locally

ES modules and the offline cache need a web server rather than opening the file directly:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Publish

In the repository's **Settings → Pages**, set the source to **Deploy from a branch**, branch `main`, folder `/ (root)`.
The site appears at `https://iamyvj.github.io/wardrobe/`.
