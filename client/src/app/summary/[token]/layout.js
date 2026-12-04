export const metadata = {
  title: "Doctor Visit Summary",
  description: "Temporary 24-hour clinical visit summary shared via HealthORE.",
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

export default function DoctorSummaryLayout({ children }) {
  return children;
}
