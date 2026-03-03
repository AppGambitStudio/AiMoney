import { createElement, useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { Dashboard } from "./pages/Dashboard";
import { InvestorProfile } from "./pages/InvestorProfile";
import { BrokerConnections } from "./pages/BrokerConnections";
import { NewsInsights } from "./pages/NewsInsights";
import { InvestorIdContext, useInvestorIdState } from "./hooks/useInvestorId";
import { PrivacyModeContext, usePrivacyModeState } from "./hooks/usePrivacyMode";
import { useCurrentInvestor } from "./api/investor";

function AppInner() {
  const { investorId, setInvestorId } = useInvestorIdState();
  const privacyMode = usePrivacyModeState();
  const { data } = useCurrentInvestor();

  // Auto-detect existing investor on startup if not already set
  useEffect(() => {
    if (!investorId && data?.data?.id) {
      setInvestorId(data.data.id);
    }
  }, [investorId, data, setInvestorId]);

  return createElement(
    InvestorIdContext.Provider,
    { value: { investorId, setInvestorId, clearInvestorId: () => { localStorage.removeItem("aimoney_investor_id"); } } },
    <PrivacyModeContext.Provider value={privacyMode}>
      <AppLayout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/profile" element={<InvestorProfile />} />
          <Route path="/brokers" element={<BrokerConnections />} />
          <Route path="/news" element={<NewsInsights />} />
        </Routes>
      </AppLayout>
    </PrivacyModeContext.Provider>,
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
