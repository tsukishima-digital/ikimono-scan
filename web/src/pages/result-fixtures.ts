import type { ClassificationResult } from "../inference/types";

type ResultFixture = {
  title: string;
  photo: string;
} & (
  | { phase: "loading-model" | "classifying" }
  | { phase: "complete"; result: ClassificationResult }
);

// Keep the photo, sample predictions and screenshot label together.
export const resultFixtures: Record<string, ResultFixture> = {
  loading: {
    title: "モデルの準備中",
    photo: "example",
    phase: "loading-model",
  },
  classifying: {
    title: "写真の判定中",
    photo: "example",
    phase: "classifying",
  },
  normal: {
    title: "通常の判定結果",
    photo: "example",
    phase: "complete",
    result: {
      accepted: true,
      executionProvider: "wasm",
      predictions: [
        {
          classInfo: {
            id: "355999",
            commonName: "ヨツスジトラカミキリ",
            scientificName: "Chlorophorus quinquefasciatus",
          },
          confidence: 0.83,
        },
        {
          classInfo: {
            id: "484607",
            commonName: "エグリトラカミキリ",
            scientificName: "Chlorophorus japonicus",
          },
          confidence: 0.12,
        },
        {
          classInfo: {
            id: "210295",
            commonName: "タケトラカミキリ",
            scientificName: "Chlorophorus annularis",
          },
          confidence: 0.05,
        },
      ],
    },
  },
  target: {
    title: "特定外来生物の注意",
    photo: "target",
    phase: "complete",
    result: {
      accepted: true,
      executionProvider: "wasm",
      predictions: [
        {
          classInfo: {
            id: "494519",
            commonName: "クビアカツヤカミキリ",
            scientificName: "Aromia bungii",
          },
          confidence: 0.954,
        },
        {
          classInfo: {
            id: "333768",
            commonName: "ホソカミキリ",
            scientificName: "Distenia gracilis",
          },
          confidence: 0.026,
        },
        {
          classInfo: {
            id: "771620",
            commonName: "ヒゲナガカミキリ",
            scientificName: "Monochamus grandis",
          },
          confidence: 0.01,
        },
      ],
    },
  },
  uncertain: {
    title: "名前がわからない場合",
    photo: "/species/363805.webp",
    phase: "complete",
    result: {
      accepted: false,
      executionProvider: "wasm",
      predictions: [
        {
          classInfo: {
            id: "499267",
            commonName: "ガムシ",
            scientificName: "Hydrophilus acuminatus",
          },
          confidence: 0.49,
        },
      ],
    },
  },
  "no-alternatives": {
    title: "ほかの候補なし",
    photo: "/species/499267.webp",
    phase: "complete",
    result: {
      accepted: true,
      executionProvider: "wasm",
      predictions: [
        {
          classInfo: {
            id: "499267",
            commonName: "ガムシ",
            scientificName: "Hydrophilus acuminatus",
          },
          confidence: 0.876,
        },
        {
          classInfo: {
            id: "494519",
            commonName: "クビアカツヤカミキリ",
            scientificName: "Aromia bungii",
          },
          confidence: 0.0004,
        },
      ],
    },
  },
  "long-name": {
    title: "長い和名",
    photo: "/species/1079051.webp",
    phase: "complete",
    result: {
      accepted: true,
      executionProvider: "wasm",
      predictions: [
        {
          classInfo: {
            id: "1079051",
            commonName: "キバネニセハムシハナカミキリ",
            scientificName: "Lemula decipiens",
          },
          confidence: 0.731,
        },
      ],
    },
  },
};
