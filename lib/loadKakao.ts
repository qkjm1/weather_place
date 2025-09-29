// lib/loadKakao.ts
let kakaoLoading: Promise<void> | null = null;

export function loadKakao(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as any).kakao?.maps) return Promise.resolve();

  if (!kakaoLoading) {
    const appkey = process.env.NEXT_PUBLIC_KAKAO_MAP_APP_KEY;
    if (!appkey) throw new Error("Kakao appkey missing (.env.local)");

    kakaoLoading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${appkey}&autoload=false&libraries=services`;
      script.async = true;
      script.onload = () => {
        (window as any).kakao.maps.load(() => resolve());
      };
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  return kakaoLoading;
}
