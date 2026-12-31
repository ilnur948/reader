import { useEffect, useRef } from 'preact/hooks';
import type { WordRef } from '../book/model';

export function ScrolledView(props: {
  html: string;
  initialTop?: number;
  initialWord?: WordRef | null;
  onProgress: (percent: number, scrollTop: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = 0;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      props.onProgress(p, el.scrollTop);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [props.html]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    requestAnimationFrame(() => {
      if (props.initialTop != null) el.scrollTop = props.initialTop;
    });
  }, [props.initialTop, props.html]);

  return (
    <div class="reader__body">
      <div ref={ref} class="reader__content" dangerouslySetInnerHTML={{ __html: props.html }} />
    </div>
  );
}
