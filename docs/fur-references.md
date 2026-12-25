# 线团的毛流和表情：制作参考

这是查阅公开资料后给建模者的建议，不是对项目已实现功能的清单。判断标准是桌面实际大小下，能否一眼看出它在看你、笑或打瞌睡。

## 近期项目筛选与技术参考

本轮只筛选 2025–2026 年发布、可核实授权、适合本机 Blender 4.5 的高质量动物毛发工程。未找到同时符合条件、可直接下载检查的示例，因此没有在仓库中引入外部模型。下列是官网项目页及公开课程介绍，不是资产授权清单。

- [Blender Conference 2025：A million little curves](https://conference.blender.org/2025/presentations/3956/) 专门讲动物全身梳毛，区分毛长、密度、材质和曲线覆盖问题。线团的试验方案是先固定密度，分别调整脸、腮、尾的毛长，再单独修正耳根或尾部弯折时的露底；不要因为局部缺毛就全身加密。
- [Blender Conference 2025：Animals for Games](https://conference.blender.org/2025/presentations/3974/) 讨论后腿、耳和尾的绑定。实际检查时先暂停呼吸等次级动作，单独旋转耳骨、尾骨，检查毛根是否跟随骨骼，再整体验收。
- [Blender Studio 2025：Blender 与 Godot 的制作流程](https://studio.blender.org/blog/our-workflow-with-blender-and-godot/) 解释了为何将可编辑的 Blender 工程与导出的 glTF 分开维护。该团队在[前期美术试验](https://studio.blender.org/blog/devlog-papercraft-woods/)中也介绍了在大块毛束面片上铺水彩纹理的做法。这一例仅作实时化流程参考。
- [Blender Studio 2026：Critter](https://studio.blender.org/characters/critter/v1/) 标明 CC BY，但下载需登录，且官方要求 Blender 5.0 或以上。不把它列为已验证的毛发样例，也未将其导入线团工程。

## 先保留表情，再加毛

- **眼口短，耳尾长。** [Disney Animation，SIGGRAPH 2023，动物角色的分区梳毛](https://disneyanimation.com/publications/creating-the-art-directed-groom-for-legend-in-disneys-strange-world/)第 1–2 节介绍了如何给眼、口附近留短毛，在高曲率的耳和尾部增补导向。线团可将眼睑、鼻口附近设为短绒区，脸颊向外下方梳。薄耳两面分别定方向，避免用三维距离找最近毛根时串到另一面。
- **先测表情。** [Blender Studio 的风格化角色流程](https://studio.blender.org/training/stylized-character-workflow/)把表情测试安排在精修拓扑前。建议用同一机位来回对比睁眼、眨眼中段和闭眼笑：上缘略深、下缘有暖色反光；主高光随眼睑收起，不能悬在闭眼弧线上。鼻口周围留出干净的浅色区。
- **先梳毛束，再打散毛尖。** [Blender 4.5 的 Clump Hair Curves](https://docs.blender.org/manual/en/4.5/modeling/geometry_nodes/hair/guides/clump_hair_curves.html)区分导向间距、沿发丝的聚拢强度和毛尖散开距离。先用少数弧形毛束定头顶和腮边轮廓，再给束内短毛少量长度变化。尾毛从根部顺着弯曲中心线流向尾尖，不要把每根毛都沿法线竖起。

## 在桌面上保住绒感

1. **区分体积与边缘。** [Lengyel 等，I3D 2001，实时毛发原理](https://hhoppe.com/proj/fur/)用体积层和轮廓片解决不同观察角度下的毛感。[Epic 的 Groom 层级说明](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-cards-and-meshes-for-grooms-in-unreal-engine)区分毛丝、毛片与网格。桌宠可取其分工：连续底面承载明暗，不透明渐尖毛束负责破轮廓。优先削减正面看不见的细丝，保留颊边、耳尖和尾尖。
2. **动画不能把毛甩离皮肤。** [Blender 4.5 glTF 导出说明](https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html)指明曲线不以原形式保留。源工程可用曲线设计，导出版本应转成网格并检查蒙皮。短毛束沿用毛根所在表面的骨骼权重，在尾巴弯曲最大时检查是否露底。
3. **以原尺寸验收。** 在浅色、深色背景上各跑一次转头、闭眼和甩尾。观察毛尖有没有连续闪烁、眼睛有没有被毛盖住、尾端有没有越出画布。若用了透明毛片，可按 [Three.js Material](https://threejs.org/docs/pages/Material.html) 在开启 MSAA 时比较 `alphaTest` 搭配 `alphaToCoverage` 的边缘效果；不要只看放大静帧。
