// Guruh taklif havolasi: /g/KOD -> /ulanish/KOD
export async function GET(_req, { params }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return new Response('Topilmadi', { status: 404 });
  return new Response(null, { status: 302, headers: { Location: '/ulanish/' + code.toUpperCase() } }); // nisbiy manzil: nginx ortida ham to'g'ri domen
}
