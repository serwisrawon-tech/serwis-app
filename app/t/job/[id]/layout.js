// the page itself holds no data, so it is built once and served ready-made
export const dynamic = 'force-static';
export function generateStaticParams() {
  return [];
}
export default function Layout({ children }) {
  return children;
}
