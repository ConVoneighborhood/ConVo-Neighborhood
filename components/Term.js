// Company terms with a hover (computer) or tap (phone) explanation. The behavior comes from /glossary.js.
export const TERM_TIPS = {
  neighbor: 'Neighbors are our customers, prospects and clients: anyone who comes to us for a product, service or project.',
  kinfolk: 'Kinfolk are our partners and brand ambassadors: people who represent ConVo Neighborhood and introduce new business.',
  resident: 'Residents are our contractors: independent professionals who do the work with us.',
};
export default function Term({ t, children }) {
  const tip = TERM_TIPS[t];
  if (!tip) return children;
  return <span className="cvn-term" tabIndex={0} data-tip={tip} aria-label={`${children}: ${tip}`}>{children}</span>;
}
