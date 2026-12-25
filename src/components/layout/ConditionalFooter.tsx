"use client";

import { usePathname } from "next/navigation";
import Footer from "./Footer";

export default function ConditionalFooter() {
  const pathname = usePathname();
  const hideFooter = pathname?.startsWith("/messages") || pathname?.startsWith("/s/");

  return (
    <div className={hideFooter ? "hidden" : "md:shrink-0"}>
      <Footer />
    </div>
  );
}