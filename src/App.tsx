import { Route, Routes } from 'react-router-dom';
import Discover from './pages/Discover';
import CampaignDetail from './pages/CampaignDetail';
import StartCampaign from './pages/StartCampaign';
import ReviewQueue from './pages/ReviewQueue';
import SponsorCalculator from './pages/SponsorCalculator';
import StubSignIn from './pages/demo/StubSignIn';
import StubCheckout from './pages/demo/StubCheckout';
import { DemoProvider } from './lib/demo-context';

export default function App() {
  return (
    <DemoProvider>
      <Routes>
        <Route path="/" element={<Discover />} />
        <Route path="/campaign/:id" element={<CampaignDetail />} />
        <Route path="/start" element={<StartCampaign />} />
        <Route path="/review" element={<ReviewQueue />} />
        <Route path="/sponsor" element={<SponsorCalculator />} />
        <Route path="/demo/bilt-signin" element={<StubSignIn />} />
        <Route path="/demo/bilt-checkout" element={<StubCheckout />} />
      </Routes>
    </DemoProvider>
  );
}
