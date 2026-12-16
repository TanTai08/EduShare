import { useEffect, useRef, useState } from 'react';
import { GoogleMark, clientId, notConfigured, type GoogleProps } from './GoogleMark';

type Identity = {
  initialize: (options: { client_id: string; callback: (response: {credential: string}) => void }) => void;
  renderButton: (element: HTMLElement, options: Record<string, string | number>) => void;
};
const identity = () => (window as Window & {google?: {accounts?: {id?: Identity}}}).google?.accounts?.id;
let loading: Promise<void> | undefined;
function load() {
  if (identity()) return Promise.resolve();
  return loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { loading = undefined; script.remove(); reject(); };
    document.head.appendChild(script);
  });
}

export function GoogleButton(props: GoogleProps) {
  const ref = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  current.current = props;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || !clientId || failed) return;
    let active = true;
    void load().then(() => {
      if (!active) return;
      const google = identity();
      if (!google) throw new Error();
      google.initialize({client_id: clientId, callback: ({credential}) => {
        if (active && !current.current.disabled && credential) current.current.accept(credential);
      }});
      google.renderButton(element, {type:'standard', text:'continue_with', shape:'rectangular', theme:'outline',
        size:'large', locale:'vi', width: Math.min(400,element.clientWidth)});
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; element.replaceChildren(); };
  }, [failed]);
  if (!clientId || failed) return <GoogleMark disabled={props.disabled} press={() => {
    props.report(clientId ? 'Đang thử tải lại Google. Kiểm tra kết nối nếu nút không xuất hiện.' : notConfigured);
    setFailed(false);
  }} />;
  return <div ref={ref} style={{minHeight:40,display:'flex',justifyContent:'center',pointerEvents:props.disabled?'none':'auto'}} />;
}
