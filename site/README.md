# Website

Sources of <https://vivativo.armotusitio.com.ar>. The generated, ready to upload files live in [`landing/`](../landing).

## Publishing

Upload **the contents** of `landing/`, including the hidden `.htaccess`, to the web root of the subdomain. No build step, database or server code is needed on the hosting. The `.htaccess` forces HTTPS, so the subdomain needs a certificate first.

## Editing

1. Change texts in `pages/`, the shared header and footer in `layout.mjs`, or styles and server settings in `static/`.
2. Run `pnpm build:landing`.
3. Commit the sources together with `landing/`. A test fails when they differ.

The pages add a content hash to the style and script addresses, so the browser and any CDN fetch a new version at once. Upload the pages and `assets/` together.

Do not edit `landing/` by hand. The logo and icon are copied from `assets/brand`, and the license page is generated from `LICENSE`. When a legal text changes, update the date in `layout.mjs`.

Keep the privacy and cookie pages true: adding analytics, forms, fonts or any third-party resource changes what they state, and the Content Security Policy blocks external resources.
