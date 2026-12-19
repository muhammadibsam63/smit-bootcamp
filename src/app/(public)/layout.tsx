import { PublicNav } from "@/components/PublicNav";
import { PublicFooter } from "@/components/PublicFooter";
import { PageTransition } from "@/components/motion/PageTransition";
import { AiChatWidget } from "@/components/AiChatWidget";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicNav />
      <main id="main-content" className="overflow-x-clip">
        <PageTransition>{children}</PageTransition>
      </main>
      <PublicFooter />
      <AiChatWidget />
    </>
  );
}
