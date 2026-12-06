import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="theme-color" content="#0A0D10" />
        <meta
          name="description"
          content="H.İ.V. — Find football pitches, join local matches, and build your club."
        />
        <title>H.İ.V. — Pitch Finder, Matches &amp; Clubs</title>
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body {
                background-color: #0A0D10;
              }
            `,
          }}
        />
      </head>
      <body style={{ backgroundColor: '#0A0D10' }}>{children}</body>
    </html>
  );
}
