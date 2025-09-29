"use client";

import { useEffect, useRef, useState } from "react";
import { loadKakao } from "../lib/loadKakao";

type CurrentWeather = {
  temperature_2m?: number;
  relative_humidity_2m?: number;
  apparent_temperature?: number;
  weather_code?: number;
};

type PlaceItem = {
  id: string;
  place_name: string;
  category_name: string;
  category_group_code: string; // 예: FD6(음식점), CE7(카페), AT4(관광명소)
  phone: string;
  place_url: string; // 카카오맵 장소 페이지
  x: string; // lon
  y: string; // lat
  road_address_name: string;
  address_name: string;
};

export default function Home() {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<any>(null);
  const mapObjRef = useRef<any>(null);
  const geocoderRef = useRef<any>(null);
  const placesRef = useRef<any>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceItem[]>([]);
  const [selected, setSelected] = useState<PlaceItem | null>(null);
  const [center, setCenter] = useState<{ lat: number; lon: number } | null>(
    null
  );
  const [region, setRegion] = useState<{
    sido?: string;
    sigungu?: string;
    dong?: string;
  }>({});
  const [weather, setWeather] = useState<CurrentWeather>({});
  const [loading, setLoading] = useState(false);

  // Kakao SDK/Map 초기화
  useEffect(() => {
    (async () => {
      await loadKakao();
      const kakao = (window as any).kakao;

      const container = mapRef.current!;
      const options = {
        center: new kakao.maps.LatLng(37.5665, 126.978), // 서울 시청
        level: 7,
      };
      const map = new kakao.maps.Map(container, options);
      mapObjRef.current = map;

      geocoderRef.current = new kakao.maps.services.Geocoder();
      placesRef.current = new kakao.maps.services.Places();

      markerRef.current = new kakao.maps.Marker({ map });

      // 최초 위치: 브라우저 위치 허용 시 반영
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          moveMap(lat, lon);
        });
      }
    })();
  }, []);

  // 지도 이동 + 역지오코딩 + 날씨
  const moveMap = async (lat: number, lon: number) => {
    const kakao = (window as any).kakao;
    const map = mapObjRef.current;
    if (!map) return;

    const latlng = new kakao.maps.LatLng(lat, lon);
    map.setCenter(latlng);
    markerRef.current.setPosition(latlng);
    setCenter({ lat, lon });

    // 역지오코딩(행정동/법정동)
    geocoderRef.current.coord2RegionCode(
      lon,
      lat,
      (res: any[], status: string) => {
        if (status === kakao.maps.services.Status.OK && res?.length) {
          // region_type: H(행정동), B(법정동). 보통 H가 자세.
          const h = res.find((r) => r.region_type === "H") || res[0];
          setRegion({
            sido: h.region_1depth_name,
            sigungu: h.region_2depth_name,
            dong: h.region_3depth_name,
          });
        }
      }
    );

    // 날씨 (Open-Meteo)
    setLoading(true);
    try {
      const url = new URL("https://api.open-meteo.com/v1/forecast");
      url.searchParams.set("latitude", String(lat));
      url.searchParams.set("longitude", String(lon));
      url.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code"
      );
      url.searchParams.set("timezone", "Asia/Seoul");

      const r = await fetch(url.toString());
      const j = await r.json();
      setWeather(j.current || {});
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };
  function badgeFromCode(code?: string) {
    if (!code) return "기타";
    // (주요 코드) FD6: 음식점, CE7: 카페, AT4: 관광명소, AD5: 숙박, CS2: 편의점
    const map: Record<string, string> = {
      FD6: "🍽️ 음식점",
      CE7: "☕ 카페",
      AT4: "🗺️ 관광명소",
      AD5: "🏨 숙박",
      CS2: "🏪 편의점",
      MT1: "🛒 마트",
    };
    return map[code] || "기타";
  }

  // 키워드 검색 (카카오 장소)
  const onSearch = () => {
    const kakao = (window as any).kakao;
    if (!placesRef.current || !query.trim()) return;

    placesRef.current.keywordSearch(
      query.trim(),
      (data: any[], status: string) => {
        if (status === kakao.maps.services.Status.OK) {
          const list: PlaceItem[] = data.map((d: any) => ({
            id: d.id,
            place_name: d.place_name,
            category_name: d.category_name,
            category_group_code: d.category_group_code,
            phone: d.phone,
            place_url: d.place_url,
            x: d.x,
            y: d.y,
            road_address_name: d.road_address_name,
            address_name: d.address_name,
          }));
          setResults(list.slice(0, 10));
        } else {
          setResults([]);
        }
      },
      { size: 10 }
    );
  };

  // 결과 클릭 시 이동
  const infoRef = useRef<any>(null);

  const onPick = (p: PlaceItem) => {
    const kakao = (window as any).kakao;
    const lat = parseFloat(p.y);
    const lon = parseFloat(p.x);

    moveMap(lat, lon); // 기존 함수: 센터/마커/날씨/역지오코딩 갱신
    setSelected(p); // ✅ 우측 상세 패널용
    setResults([]); // 목록 닫기

    // 간단한 인포윈도우 표시
    if (!infoRef.current)
      infoRef.current = new kakao.maps.InfoWindow({ removable: true });
    const iwContent = `
    <div style="padding:8px 10px;max-width:220px;">
      <div style="font-weight:700;margin-bottom:4px;">${p.place_name}</div>
      <div style="font-size:12px;color:#666;">${
        p.road_address_name || p.address_name || ""
      }</div>
    </div>`;
    infoRef.current.setContent(iwContent);
    infoRef.current.open(mapObjRef.current, markerRef.current);
  };

  // 날씨 코드 → 간단 라벨
  const weatherLabel = (code?: number) => {
    if (code == null) return "-";
    // Open-Meteo Weather code 간단 매핑
    if ([0].includes(code)) return "맑음";
    if ([1, 2, 3].includes(code)) return "구름 조금/많음";
    if ([45, 48].includes(code)) return "안개";
    if ([51, 53, 55, 56, 57].includes(code)) return "이슬비";
    if ([61, 63, 65, 66, 67].includes(code)) return "비";
    if ([71, 73, 75, 77].includes(code)) return "눈";
    if ([80, 81, 82].includes(code)) return "소나기";
    if ([95, 96, 99].includes(code)) return "뇌우";
    return `코드 ${code}`;
    // 정확 맵핑표: https://open-meteo.com/en/docs
  };

  return (
    <div
      style={{ minHeight: "100dvh", fontFamily: "ui-sans-serif, system-ui" }}
    >
      <header style={{ padding: "12px 16px", borderBottom: "1px solid #eee" }}>
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>
          지역검색 · 날씨 · 지역정보
        </h1>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "340px 1fr",
          gap: 12,
          padding: 16,
        }}
      >
        {/* 왼쪽 패널 */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearch()}
              placeholder="장소/지역을 검색하세요 (예: 서울역, 부산 해운대)"
              style={{
                flex: 1,
                padding: "10px 12px",
                border: "1px solid #ddd",
                borderRadius: 10,
                outline: "none",
              }}
            />
            <button
              onClick={onSearch}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid #222",
                background: "#111",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              검색
            </button>
          </div>

          {results.length > 0 && (
            <div
              style={{
                border: "1px solid #eee",
                borderRadius: 10,
                overflow: "hidden",
              }}
            >
              {results.map((p) => (
                <button
                  key={`${p.place_name}-${p.x}-${p.y}`}
                  onClick={() => onPick(p)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 12px",
                    borderBottom: "1px solid #f3f3f3",
                    background: "#fff",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{p.place_name}</div>
                  <div style={{ fontSize: 12, color: "#666" }}>
                    {p.road_address_name || p.address_name}
                  </div>
                </button>
              ))}
            </div>
          )}

          <section
            style={{ border: "1px solid #eee", borderRadius: 10, padding: 12 }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              선택한 지역
            </h2>
            <div style={{ fontSize: 14, color: "#333", lineHeight: 1.6 }}>
              <div>
                시/도: <b>{region.sido ?? "-"}</b>
              </div>
              <div>
                시/군/구: <b>{region.sigungu ?? "-"}</b>
              </div>
              <div>
                동/읍/면: <b>{region.dong ?? "-"}</b>
              </div>
              <div>
                좌표:{" "}
                <b>
                  {center
                    ? `${center.lat.toFixed(5)}, ${center.lon.toFixed(5)}`
                    : "-"}
                </b>
              </div>
            </div>
          </section>

          <section
            style={{ border: "1px solid #eee", borderRadius: 10, padding: 12 }}
          >
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
              현재 날씨
            </h2>
            {loading ? (
              <div>불러오는 중…</div>
            ) : (
              <div style={{ fontSize: 14, color: "#333", lineHeight: 1.8 }}>
                <div>
                  상태: <b>{weatherLabel(weather.weather_code)}</b>
                </div>
                <div>
                  기온: <b>{weather.temperature_2m ?? "-"} ℃</b>
                </div>
                <div>
                  체감온도: <b>{weather.apparent_temperature ?? "-"} ℃</b>
                </div>
                <div>
                  습도: <b>{weather.relative_humidity_2m ?? "-"} %</b>
                </div>
              </div>
            )}
            <p style={{ marginTop: 8, fontSize: 12, color: "#888" }}></p>
          </section>
        </aside>
        {/* ===== 장소 상세 ===== */}
        {selected && (
          <section
            style={{
              border: "1px solid #eee",
              borderRadius: 10,
              padding: 12,
              marginTop: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "start",
                gap: 8,
              }}
            >
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>
                  {selected.place_name}
                </h2>
                <div style={{ fontSize: 12, color: "#666", marginBottom: 6 }}>
                  {selected.category_name || "카테고리 없음"}
                </div>
              </div>
              <button
                onClick={() => setSelected(null)}
                style={{
                  border: "1px solid #eee",
                  background: "#fafafa",
                  borderRadius: 8,
                  padding: "6px 10px",
                  cursor: "pointer",
                }}
              >
                닫기
              </button>
            </div>

            <div style={{ fontSize: 14, lineHeight: 1.7, color: "#333" }}>
              <div>
                <b>도로명</b> : {selected.road_address_name || "-"}
              </div>
              <div>
                <b>지번</b> : {selected.address_name || "-"}
              </div>
              <div>
                <b>전화</b> :{" "}
                {selected.phone ? (
                  <a href={`tel:${selected.phone}`}>{selected.phone}</a>
                ) : (
                  "-"
                )}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 10,
                flexWrap: "wrap",
              }}
            >
              {/* 카카오맵 장소페이지 */}
              <a
                href={selected.place_url}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid #222",
                  background: "#111",
                  color: "#fff",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                카카오맵 상세
              </a>
              {/* 길찾기 링크 (카카오맵 링크 규격) */}
              <a
                href={`https://map.kakao.com/link/to/${encodeURIComponent(
                  selected.place_name
                )},${selected.y},${selected.x}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid #ddd",
                  textDecoration: "none",
                }}
              >
                길찾기
              </a>
              {/* 카테고리 뱃지 */}
              <span
                style={{
                  padding: "8px 10px",
                  borderRadius: 999,
                  background: "#f5f5f5",
                  border: "1px solid #eee",
                  fontSize: 12,
                }}
              >
                {badgeFromCode(selected.category_group_code)}
              </span>
            </div>
          </section>
        )}

        {/* 지도 영역 */}
        <main>
          <div
            ref={mapRef}
            style={{
              width: "100%",
              height: "calc(100dvh - 80px)",
              minHeight: 480,
              borderRadius: 12,
              border: "1px solid #eee",
            }}
          />
        </main>
      </div>
    </div>
  );
}
