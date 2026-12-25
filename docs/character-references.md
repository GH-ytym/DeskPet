# 线团 · 插画选图与改模记录

核对日期：2026-12-25。Pixiv 本次未能加载。以下只记录看过公开预览或原帖图片的作品，不保存原图、不导入第三方模型。原页互动会变化；Sketchfab 的赞是整件作品的 likeCount，Blender Artists 的赞只计算原帖首楼。两个站点的绝对数不直接比较。

## 主参考：一眼能看出小动物在回应

| 原作与作者 | 时间 · 赞 | 采用的观察 |
| --- | --- | --- |
| [Cute Chibi Cat](https://sketchfab.com/3d-models/cute-chibi-cat-8a7876b624554441b89926cfa380f36e) · `_polybit_` | 2026-04-29 · [151](https://api.sketchfab.com/v3/models/8a7876b624554441b89926cfa380f36e) | 歪头、单眼笑和掌心露出构成清楚的三角关系。将线团的手腕单独绑定，抬起靠近镜头的一侧，保留另一只眼的视线。 |
| [Cute Cat ( Tuxedo )](https://sketchfab.com/3d-models/cute-cat-tuxedo-a0ee84e801c64c908f5103c1a89e8f5a) · SEMA Game Studio | 2025-06-24 · [129](https://api.sketchfab.com/v3/models/a0ee84e801c64c908f5103c1a89e8f5a) | 短毛边缘不抢眼睛与小爪的轮廓。只把掌心毛长压短，不削薄颊毛和尾毛。 |

## 辅助参考：色块与睡姿

从 [Blender Artists 动物标签年度榜](https://blenderartists.org/tag/animals/l/top?period=yearly) 选取下列两幅。核对时分别排第 7、14，名次是该站主题排序，并非按赞数计算的全站排名。

- [Tigerfox — 2D Style Short Animation](https://blenderartists.org/t/tigerfox-2d-style-short-animation/1646893) · Andrew Ryabinin，2026-07-03，36 赞。首帖中有二维感的角色插图。参考大块颜色划分面部的方式；线团用暖杏色头顶、奶白双弧和短额斑，保留自己的圆耳，不使用原图的条纹或紫色配色。
- [For, renard](https://blenderartists.org/t/for-renard/1646794) · geoffroy，2026-07-02，22 赞。睡狐的长尾能把剪影收成一团。线团改为坐着把尾巴包在胸前，留出眼、鼻与脚尖，尾尖红线形成开口心形。

## 复核入口

- `art/blender/thread.blend`：切到第 49 帧按 F12，观察掌垫、指尖、眨眼和舌尖。第 1 帧看待机轮廓。
- `apps/desktop/src/renderer/companion.ts`：检查左右两端的腕部朝向以及四段尾骨的折叠顺序。桌面版本不播放离线渲染视频。
- [点击时的窗口截图](screenshots/hello.png) · [专注时的窗口截图](screenshots/nap.png)。
