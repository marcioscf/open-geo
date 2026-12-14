export default function Home() {
  return (
    <main>
      <h1>Exemplo de negociação de Markdown</h1>
      <p>Esta página é renderizada pelo servidor. O Markdown é gerado no primeiro pedido.</p>
      <ul>
        <li><a href="/docs/manual">Markdown escrito à mão</a></li>
        <li><a href="/docs/client">Conteúdo carregado pelo navegador</a></li>
      </ul>
    </main>
  );
}
