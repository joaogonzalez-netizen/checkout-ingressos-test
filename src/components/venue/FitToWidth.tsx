"use client";

import { useEffect, useRef, useState } from "react";

/** Reduz o conteúdo (sem cortar) até caber na largura disponível. Nunca amplia. Usado na prévia do mapa. */
export function FitToWidth({ children, min = 0.3 }: { children: React.ReactNode; min?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const natural = i.scrollWidth;
      const scale = natural > 0 ? Math.max(min, Math.min(1, o.clientWidth / natural)) : 1;
      setFit((cur) => (cur.scale === scale && cur.height === i.offsetHeight ? cur : { scale, height: i.offsetHeight }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [min]);

  return (
    <div ref={outer} className="vm-fit" style={{ height: fit.height ? fit.height * fit.scale : undefined }}>
      <div ref={inner} className="vm-fit-inner" style={{ transform: `scale(${fit.scale})` }}>
        {children}
      </div>
    </div>
  );
}
