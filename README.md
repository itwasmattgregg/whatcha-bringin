# Watcha Bringin 🎉

A React Native app for planning potluck-style gatherings with friends. Coordinate who's bringing what, send invites via text, and make every gathering a delicious success!

## Project Structure

```
whatcha-bringin/
├── mobile/          # React Native app (Expo)
├── api/             # Next.js API backend
├── website/         # Marketing website (Next.js)
└── app-store-assets/ # App store listing materials
```

## Getting Started

### Prerequisites

- Node.js 22.13+ (required by Expo SDK 58)
- Xcode 26.4+ for local iOS builds
- npm or yarn
- MongoDB (local or MongoDB Atlas)
- Cloudinary account (for image storage)
- Expo CLI (for mobile development)

### Accounts

There is no sign-up. **Get Started** creates an account that belongs to that
phone, which keeps a random 256-bit session token in secure storage. **Back Up
Account** saves a file with a recovery key, and **Restore from a backup** uses it
to sign in on another phone. The database stores only hashes of tokens and keys,
so a lost account without a backup can't be recovered.

To test as several users, use several simulators, or log out and tap **Get
Started** again.

### Setup

#### 1. API Backend

```bash
cd api
npm install
# Create .env.local (see ENV_SETUP.md)
npm run dev
```

The API will run on `http://localhost:3000`

Create the MongoDB indexes once per database with `npm run db:indexes`. It is
safe to re-run. Production deploys on Vercel do this automatically, using the
project's production variables; preview deploys don't. If the database can't be
reached, the deploy fails and the previous version stays live. The same step deletes any
phone numbers left from the old sign-in.

Uploaded photos are deleted from Cloudinary along with their gathering or
account, or when a cover image is replaced. `npm run images:cleanup` lists
photos that no gathering uses any more, such as ones left behind before this was
added. Add `-- --delete` to delete them. Only run it with the environment that
owns the Cloudinary account: photos belonging to any other database look unused.

`npm test` needs `MONGODB_URI` and the other required variables set. It writes
and deletes test records, so point it at a local or throwaway database.

#### 2. Mobile App

```bash
cd mobile
npm install
# Create .env (see ENV_SETUP.md)
npm start
```

#### 3. Marketing Website

```bash
cd website
npm install
npm run dev
```

The website will run on `http://localhost:3000` (or next available port)

## Environment Variables

### API (.env.local)

- `MONGODB_URI` - MongoDB connection string
- `MONGODB_DB_NAME` - Database name
- `JWT_SECRET` - Only needed until sign-ins from the old phone number login expire (30 days)
- `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name
- `CLOUDINARY_API_KEY` - Cloudinary API key
- `CLOUDINARY_API_SECRET` - Cloudinary API secret
- `APP_URL` - Your app URL (for invite links)

### Mobile (.env)

- `EXPO_PUBLIC_API_URL` - API backend URL

## Deployment

### API & Website (Vercel)

1. Push code to GitHub
2. Import projects in Vercel:
   - Import `api` directory
   - Import `website` directory
3. Add environment variables in Vercel dashboard
4. Deploy!

### Mobile App

#### Setup EAS CLI

1. Install EAS CLI globally (if not already installed):
   ```bash
   npm install -g eas-cli
   ```

2. Login to your Expo account:
   ```bash
   eas login
   ```
   (Create an account at https://expo.dev if you don't have one)

3. Configure EAS in your project:
   ```bash
   cd mobile
   eas build:configure
   ```
   This creates an `eas.json` configuration file.

#### iOS
1. Build with EAS: `eas build --platform ios`
2. Submit to App Store: `eas submit --platform ios`

#### Android
1. Build with EAS: `eas build --platform android`
2. Submit to Play Store: `eas submit --platform android`

**Note:** Before building, make sure you have:
- An Expo account (free tier works)
- iOS: Apple Developer account ($99/year) for App Store submission
- Android: Google Play Developer account ($25 one-time) for Play Store submission

## Features

- 📱 No sign-up, with backup files for moving to a new phone
- 🎉 Create custom gatherings with images, dates, and locations
- 🍽️ Coordinate food and drink items
- ✨ Claim items with custom descriptions
- 📨 Send invites via SMS
- ☕ Support the developer (Buy Me a Coffee)

## Tech Stack

- **Mobile**: React Native (Expo), React Navigation, TanStack Query
- **Backend**: Next.js API Routes, MongoDB, Cloudinary
- **Website**: Next.js, Tailwind CSS
- **Deployment**: Vercel

## License

MIT

## Support

For support, visit https://whatcha-bringin.app/support

