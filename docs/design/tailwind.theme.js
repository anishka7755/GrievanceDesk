// Tailwind v3 theme for Grievance Desk, read back from the design's compiled CSS.
// Colour conflicts between screens are resolved in DESIGN_RULES.md (the majority value is used here).
// client/tailwind.config.js:  theme: { extend: require('../docs/design/tailwind.theme.js') }
// Note: the design uses the classes font-headline and font-body, and spacing names like px-space-md, gap-gutter, px-margin.
module.exports = {
  colors: {
  "background": "#fcf9f2",
  "borderhair": "#e5dcc6",
  "error": "#ba1a1a",
  "error-container": "#ffdad6",
  "error-light": "#fde8e8",
  "ink": "#1c1a17",
  "ink-muted": "#605a52",
  "l-primary": "#023a1b",
  "line": "#e5dcc6",
  "on-error": "#ffffff",
  "on-error-container": "#93000a",
  "on-primary": "#ffffff",
  "on-primary-container": "#8ec399",
  "on-primary-fixed": "#00210d",
  "on-primary-fixed-variant": "#1e502f",
  "on-secondary": "#ffffff",
  "on-secondary-container": "#5c693d",
  "on-secondary-fixed": "#151f00",
  "on-secondary-fixed-variant": "#3f4b23",
  "on-surface": "#1c1c18",
  "on-surface-variant": "#414941",
  "on-tertiary-container": "#494010",
  "on-tertiary-fixed": "#211b00",
  "outline": "#717971",
  "outline-variant": "#c1c9bf",
  "paper": "#fcf9f2",
  "primary": "#023a1b",
  "primary-container": "#1f5130",
  "primary-fixed": "#b9f0c3",
  "primary-light": "#eaf3ec",
  "secondary": "#566338",
  "secondary-container": "#dae9b2",
  "secondary-fixed": "#dae9b2",
  "sheet": "#fffdf8",
  "surface": "#fcf9f2",
  "surface-container": "#f0eee7",
  "surface-container-high": "#ebe8e1",
  "surface-container-highest": "#e5e2db",
  "surface-container-low": "#f6f3ec",
  "surface-container-lowest": "#ffffff",
  "tertiary": "#695e2c",
  "tertiary-container": "#b9ac72",
  "tertiary-fixed": "#f2e3a4",
  "tertiary-light": "#fbf5e2"
},
  fontSize: {
  "body-md": [
    "16px",
    {
      "lineHeight": "24px",
      "fontWeight": "400"
    }
  ],
  "body-sm": [
    "14px",
    {
      "lineHeight": "20px",
      "fontWeight": "400"
    }
  ],
  "headline-lg": [
    "28px",
    {
      "lineHeight": "36px",
      "fontWeight": "600"
    }
  ],
  "headline-md": [
    "22px",
    {
      "lineHeight": "30px",
      "fontWeight": "600"
    }
  ],
  "headline-sm": [
    "18px",
    {
      "lineHeight": "26px",
      "fontWeight": "600"
    }
  ],
  "label-lg": [
    "14px",
    {
      "lineHeight": "20px",
      "fontWeight": "600"
    }
  ],
  "label-md": [
    "12px",
    {
      "lineHeight": "16px",
      "fontWeight": "600"
    }
  ],
  "label-sm": [
    "11px",
    {
      "lineHeight": "14px",
      "fontWeight": "600"
    }
  ],
  "display-lg": [
    "38px",
    {
      "lineHeight": "46px",
      "fontWeight": "600"
    }
  ],
  "body-lg": [
    "19px",
    {
      "lineHeight": "28px",
      "fontWeight": "400"
    }
  ]
},
  spacing: {
  "space-xs": ".25rem",
  "space-sm": ".5rem",
  "space-md": "1rem",
  "space-lg": "1.5rem",
  "space-xl": "2.5rem",
  "gutter": "1.5rem",
  "margin": "2rem"
},
  fontFamily: { headline: ['Newsreader', 'Georgia', 'serif'], body: ['"Source Sans 3"', '"Segoe UI"', 'system-ui', 'sans-serif'] },
};
