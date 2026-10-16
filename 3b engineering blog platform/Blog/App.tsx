import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./Index";
import Post from "./Post";
import Compose from "./Compose";

export default function App() {
  return (
    <BrowserRouter basename={window.__ROUTE_PATH__}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/p/:slug" element={<Post />} />
        <Route path="/write" element={<Compose />} />
        <Route path="*" element={<Index />} />
      </Routes>
    </BrowserRouter>
  );
}
