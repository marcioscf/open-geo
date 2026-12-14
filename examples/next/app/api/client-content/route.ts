export async function GET() {
  await new Promise((resolve) => setTimeout(resolve, 250));
  return new Response('Conteúdo público carregado assincronamente.', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
