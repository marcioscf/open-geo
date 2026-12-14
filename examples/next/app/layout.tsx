import type { ReactNode } from 'react';
import Link from 'next/link';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <nav aria-label="Exemplos"><Link href="/">Início</Link> · <Link href="/docs/client">Exemplo client-side</Link></nav>
        {children}
      </body>
    </html>
  );
}
