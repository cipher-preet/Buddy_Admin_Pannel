# Buddy Admin Panel

## Build Windows App

Run this command to generate the Windows installer and portable app:

```bash
npm run dist:win
```

This command runs the full build flow:

```bash
npm run icons
vite build
node scripts/build-win.mjs
```

The generated files are written to the `release/` folder.

## Frontend Build Only

Run this if you only want to build the frontend:

```bash
npm run build
```
