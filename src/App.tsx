import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import SimulationConfig from "@/pages/SimulationConfig";
import Monitor from "@/pages/Monitor";
import Visualization from "@/pages/Visualization";
import BatchSimulation from "@/pages/BatchSimulation";
import ReportCenter from "@/pages/ReportCenter";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<SimulationConfig />} />
          <Route path="/monitor" element={<Monitor />} />
          <Route path="/visualization" element={<Visualization />} />
          <Route path="/batch" element={<BatchSimulation />} />
          <Route path="/report" element={<ReportCenter />} />
        </Route>
      </Routes>
    </Router>
  );
}
