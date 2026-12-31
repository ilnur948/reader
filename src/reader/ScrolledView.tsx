import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

export function ScrolledView(props: {
  html: string;
  onProgress: (percent: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current!;
    el.scrollTop = 0;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      props.onProgress(max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [props.html]);

  return (
    <div class="reader__body">
      <div ref={ref} class="reader__content" dangerouslySetInnerHTML={{ __html: props.html }} />
    </div>
  );
}