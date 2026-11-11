# Suanlizi 宣传页

Suanlizi（本地个人 Agent 工作台）的独立宣传站点。纯静态，零网络请求，
纯 HTML + CSS + JavaScript，没有任何构建步骤和第三方运行时。

## 两种打开方式

**方式一：单文件，双击即开（推荐用于分发）**

```bash
npm run promo:build
# 生成 promo/suanlizi-promo.html
```

产物是单个 HTML 文件，CSS、three、gsap 与全部模块都已内联，
双击就能打开，可以直接发给别人，不需要服务器。

**方式二：源码目录 + 本地服务器（改代码时用）**

```bash
npm run promo
# 打开 http://127.0.0.1:5199/
```

源码用的是 ES Module，浏览器在 `file://` 下会以跨源方式请求模块文件，
CORS 校验必然失败，所以走源码目录时必须起一个静态服务器。
任何静态服务器都行：`npx serve promo`、`php -S 127.0.0.1:5199 -t promo`、编辑器内置的 Live Server 均可。

## 目录

```
promo/
├── index.html              页面结构
├── suanlizi-promo.html     构建产物：内联后的单文件版（npm run promo:build 生成）
├── serve.mjs               零依赖静态服务器（npm run promo）
├── build-standalone.mjs    把 CSS / three / gsap / 模块内联成单文件
├── assets/styles.css       全部样式
├── scripts/
│   ├── main.js             入口：装配各模块、GSAP 编排、视角切换
│   ├── gl/
│   │   ├── stage.js        Three.js 舞台：GPU 粒子形变 + 三渲二核心体
│   │   └── shapes.js       六种粒子目标形状的生成器
│   ├── fx/
│   │   └── canvas-fx.js    Canvas 2D 三层：流场粒子、傅里叶本轮、热成像
│   └── data/views.js       文案与配色数据
└── vendor/                 three r169 + gsap 3.12（本地化，不走 CDN）
```

## 几个实现要点

**粒子形变**：`position` 与 `aTarget` 两套顶点属性，着色器按 `uMorph` 插值，
每个粒子带随机延迟把形变推成波浪。形变结束后必须调用 `stage.commitMorph()`，
把 `aTarget` 写回 `position` 并把 `uMorph` 归零，否则下一次形变会从最初的形状出发。

**傅里叶本轮**：对心形曲线做复信号 DFT，`k` 取 `-terms..terms` 全范围。
负频率系数**不是**正频率系数的共轭（曲线的 x 与 y 谐波结构可以不对称），
正负两侧必须各自算、各自用相位。当前 30 阶下笔尖到目标曲线的平均距离 0.55px。

**常驻 3D 画布**：`#gl-canvas` 是 `position: fixed` 的整页画布，
随滚动在左右换位给文字让位。`#views` 之后的区块加了 `.section-solid` 实底来盖住画布。

## 依赖

- three r169 —— 粒子形变、toon 材质核心体、反向壳描边
- gsap 3.12 + ScrollTrigger —— 入场时间线、滚动触发、视角切换补间

两者都已 vendor 进 `vendor/`，`npm install` 不需要装它们。
