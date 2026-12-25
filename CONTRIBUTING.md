# Contributing

You can add a model in two ways. Both follow the same rules, and a person reviews both.

- **On the website:** open Contribute, sign in and fill in the form.
- **With a pull request:** add a folder to `public/models/`.

## Rules for a model

1. **Sources.** Name each source and say what you used it for. The reviewer will open them.
2. **Limits.** Say what the model leaves out, simplifies or assumes.
3. **What the AI got wrong.** Say what was wrong and how you found it. If you found nothing, say what you checked.
4. **Who checked it.** Do not write that an expert checked it unless one did.
5. **Licence.** Choose MIT, CC BY 4.0 or CC0. Name the author. List the libraries, fonts, images and tools inside the file, with their licences.

## Rules for the model file

- One HTML file with everything inside, 10 MB at most (1.5 MB after gzip on the website form).
- No internet access. The site blocks it.
- It runs in a sandbox. Cookies, `localStorage`, pop-ups and downloads do not work.
- It must work on a phone.
- The code must be readable enough to review. Say where bundled libraries come from.

## Add a model with a pull request

```
public/models/your-model/
  model.html     required
  model.json     required
  poster.jpg     optional, 4:3, shown on the model page
  card.jpg       optional, 4:3, shown on the home page
```

Copy `public/models/espresso/model.json` and change it. The fields are described in `shared/model.ts`. Then run `npm run check`. It stops with a message if a field is missing.

## Change the website

Open an issue first for a large change. Keep website text in simple English. Run `npm run check`, and `npm run test:api` if you changed `worker/`.

## Reviewing a model

Review is the main safety step. The sandbox keeps a model away from accounts and the API, but it cannot judge what the model shows.

- Read the code. Look for hidden or scrambled parts, links to other sites and anything that asks for personal data.
- Do not type anything private into a model you are testing.
- Open every source and compare the numbers.
- Check that the third-party licences allow sharing.

## Report a security problem

Do not open a public issue. Use "Report a vulnerability" on the repository's Security tab.
