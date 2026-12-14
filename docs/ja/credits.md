# Petit Map Overlay の資料の出典と権利について

[← README](../../README.ja.md)　|　[한국어](../자료%20출처.md) · [English](../en/credits.md) · **日本語** · [简体中文](../zh-CN/credits.md) · [繁體中文](../zh-TW/credits.md)

Petit Map Overlay は、自分の惑星を設計し、ゲーム画面と見比べるための無料の非公式ファンツールです。『プチプラネット』の運営会社や PetitMaker チームの公式製品ではありません。本ツールの画面共有、自動追従、オーバーレイの使用について、ゲームの運営会社が個別に承認したことは確認できていません。

## 利用許諾の範囲

[PetitMaker](https://github.com/Stry233/PetitMaker) チームから、同チームが権利を持つ2つの惑星のマップおよびアイテムの変換データを本ツールに含め、個人で利用することと、単体の HTML、Windows 実行ファイル、無料のウェブサイトの形で非営利目的で無償配布することについて許可を得ています。この許可によってゲーム素材の権利が移転したり、第三者にデータ単体での再配布が許可されたりすることはありません。

本プロジェクト独自のコードには、ソースコードのライセンスを特に指定していません。後述の PetitMaker のソフトウェア利用条件は、その適用対象に限られます。外部資料の権利は各権利者に帰属します。

## 標準の惑星と配置データ

参照したバージョンは [Stry233/PetitMaker のコミット 72de374d](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a) です。[PetitMaker のウェブサイト](https://petitmaker.cc/)やゲームの更新により、現在の図面と差が生じることがあります。

| 参照資料 | 図面への反映内容 |
| --- | --- |
| [Hexia](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/hexia.json) と [Taffeh](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/tafa.json) のマップの計測値 | 169×140マスの海、砂浜、境界、芝生の区分、初期状態の山と水域の高さや角の形、広場、桟橋、区画の位置を反映しています。オフラインでも開けるように、区画データを圧縮して `web/planets.js` に収録しています。 |
| [グリッドと固定施設の仕様](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/game/profile.ts)と[マップの区画](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/grid/map-chunks.ts) | 家具と地形のグリッドの半マスのずれ、16×16マスの区画、外海を含む表示範囲、固定施設の大きさと向きを反映しています。 |
| [アイテムごとの配置データ](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog) | アイテムの識別子、英語名、占有マス数、色、回転と配置の条件を `web/catalog.js` にまとめています。韓国語名は本ツールでの検索用に翻訳したもので、ゲームの公式訳とは異なる場合があります。 |
| [配置ルール](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/rules)と[マップの保存形式](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save) | 山を支える地形の条件、滝の周囲の高さ、アイテム同士の間隔など、主な条件をチェックします。標準の惑星のマップは v3 形式の JSON でやり取りできます。 |

旧バージョンのマップに大きさが記録されていない建物、施設、スロープの計15種類は、[初期の配置仕様](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog/footprint-baseline.json)を基に位置を換算します。

アイテムの記号、床の模様、広場、桟橋は、Petit Map Overlay の `web/scenery.js` で独自に描画しています。PetitMaker のアイコンや 3D モデル、ゲームの床のテクスチャやキャラクターのポートレートは含まれていません。同じ種類のアイテムは図面上の記号が似ていることがあるため、名前と大きさも確認してください。

## PetitMaker の権利表記

**PetitMaker (谷地工坊)**

Copyright 2026 PetitMaker contributors

元のソフトウェアの利用条件は [Functional Source License 1.1, ALv2 Future License](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/LICENSE) と[元の著作権表示](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/NOTICE)に記載されています。このライセンスは、競合を目的とした商用提供を制限し、適用対象を再配布する際には著作権表示とライセンス本文またはそのリンクを保持するよう定めています。各バージョンの公開から2年が経過すると、そのバージョンには Apache License 2.0 も適用されます。

[資料ごとの権利と出典](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/docs/ASSET_LICENSES.md)では、標準の惑星の計測値をゲームに由来する資料として分類しています。ソフトウェアのライセンスとは別に、ゲーム素材、プロジェクトの名称とロゴ、イラスト、ユーザーが作成したマップにはそれぞれの権利関係があります。資料を個別に再利用したり一般に配布したりする場合は、各資料の条件を確認してください。PetitMaker チームの連絡先は [petit.maker@outlook.com](mailto:petit.maker@outlook.com) です。

## プチプラネット

© COGNOSPHERE

> All other property not derived from Petit Planet, and all rights, title, and interest therein (including intellectual property rights), belong to their respective rights holders.

上記は[『プチプラネット』の二次創作ガイドライン第3章](https://planet.hoyoverse.com/en-us/news/168315)に基づく表記です。[韓国語版ガイドライン](https://planet.hoyoverse.com/ko-kr/news/168315)第4条 Q5 の無許可のプラグインに関する制限と、[フェアプレイに関するお知らせ](https://planet.hoyoverse.com/en-us/news/167485)もご確認ください。図面はゲームとは別のウィンドウに表示されます。ゲームデータを変更したり、入力を自動化したりする機能はありません。
