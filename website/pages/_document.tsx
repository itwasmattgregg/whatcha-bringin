import Document, { Html, Head, Main, NextScript } from 'next/document';
import { SITE_NAME } from '../lib/seo';

class MyDocument extends Document {
  render() {
    return (
      <Html lang="en">
        <Head>
          <meta name="application-name" content={SITE_NAME} />
        </Head>
        <body className="antialiased">
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}

export default MyDocument;
