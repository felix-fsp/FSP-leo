# FSP

> Quotes, time, invoices and payments. All in one place.

A clean, responsive, static marketing and account-preview website for **FSP**, built with plain HTML5, CSS3, and vanilla ES-module JavaScript.

## Running locally

Because the JavaScript files use standard ES modules (`type="module"`), serve the project over a local static HTTP server (or open via an editor live-server extension):

```bash
# Option 1: Node.js
npx serve .

# Option 2: Python 3
python3 -m http.server 8080
```

Then open `http://localhost:3000` (or `http://localhost:8080`) in your browser.

## Folder structure

```text
/
├── index.html          # Main landing page (hero preview, features, timeline, benefits, FAQ, CTA)
├── login.html          # Client-side validated login page (ready for Supabase Auth)
├── signup.html         # Client-side validated sign-up page (ready for Supabase Auth)
├── contact.html        # Client-side validated contact form
├── 404.html            # Not-found page
├── assets/
│   ├── css/
│   │   ├── tokens.css      # Design tokens (light/dark palettes, spacing, radii, shadows, type scale)
│   │   ├── base.css        # CSS reset, typography, container, focus states, scroll reveal
│   │   ├── components.css  # Navbar, mobile drawer, buttons, theme toggle, badges, forms, footer
│   │   └── pages.css       # Hero dashboard preview, feature cards, timeline, FAQ, auth & contact layouts
│   ├── js/
│   │   ├── main.js         # Entry point, FAQ accordion, dashboard invoice filter, scroll reveal
│   │   ├── theme.js        # Light/dark theme toggle with localStorage + prefers-color-scheme
│   │   ├── nav.js          # Keyboard-accessible mobile drawer + IntersectionObserver scroll spy
│   │   └── forms.js        # Inline validation, aria-live announcements, password visibility toggles
│   └── img/
│       ├── logo.svg        # FSP SVG logo
│       └── favicon.svg     # FSP SVG favicon
└── README.md
```

## Deploying to Firebase Hosting

You can deploy this static folder directly to Firebase Hosting without any build step:

1. Install the Firebase CLI if you have not already:

   ```bash
   npm install -g firebase-tools
   ```

2. Authenticate and initialize Hosting in the project root:

   ```bash
   firebase login
   firebase init hosting
   ```

   - Select your Firebase project.
   - Set the **public directory** to `.`
   - Choose **No** when asked to configure as a single-page app (each `.html` page is served directly, and Firebase Hosting automatically serves `404.html` for unknown routes).
   - Do **not** overwrite existing `index.html` or `404.html` files.

3. Deploy to Firebase Hosting:

   ```bash
   firebase deploy
   ```
