# CarVypaar 3D drive

A scroll-driven 3D tour of CarVypaar, served at `/drive`. Plain files with no build step.

- `index.html`: the text panels, styles and controls
- `page.js`: the price check, the auction and the admin review desk
- `world.js`: the road, city, hoardings and camera (three.js r128, in `three.min.js`)
- `prices.js`: estimates saved from the price model
- `photos.js`: the screens and photos on the hoardings (demo data, number plates blurred)

It makes no API calls. To change a screen, replace its entry in `photos.js`.
