export const metadata = {
  title: "Emergency Panic Link",
  description: "Confirmation-gated emergency alert trigger on HealthORE.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function PanicLinkLayout({ children }) {
  return children;
}
