export const metadata = {
  title: "Emergency Health ID",
  description: "Privacy-filtered emergency medical profile card on HealthORE.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function PublicCardLayout({ children }) {
  return children;
}
