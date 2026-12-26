# 线团 · 从模型到桌角

## 实现选择

[Desktop Mate 商店页](https://store.steampowered.com/app/3301060/Desktop_Mate/) 展示了桌面上的 3D 角色互动；它是体验参考，不代表我们知道对方内部的建模方法。对照 [Live2D 变形器](https://docs.live2d.com/en/cubism-editor-manual/deformer/) 和 [Spine 网格权重](https://esotericsoftware.com/spine-weights)，2D 分层能做局部运动，但跨屏折返需要正面、侧面之间连续转身。这里选择了实体网格、正交相机和运行时骨骼驱动。插画只负责面板、道具和回退。

## 绒毛版本

[插画选图与改模记录](character-references.md) · [近期项目筛选与制作参考](fur-references.md)。没有导入第三方动物资产。近景及桌面共用体型、20 根骨骼、毛流和颜色分区，不共用毛发几何。眼鼻区短绒，颊侧外梳，尾巴沿中心线走向。弯曲依赖蒙皮，不做物理发丝碰撞。

![奶茶绒版线团 · Blender 摄影棚第 49 帧，并非桌面截图](screenshots/thread-studio.png)

奶茶绒版保持红围巾、星星与尾尖红线三个辨识点，不叠加新配饰。圆耳轮廓略放大，耳窝收深；颊毛按三个方向梳开，额头奶白斑与暖杏毛色分开。眼睛使用二次曲面上的暗瞳、琥珀虹膜和三处贴合角膜的高光；微弧眉毛跟随头部，高光随眼球一起收起。这样侧脸、眨眼和露出掌垫时仍可读出表情。

| 集合 | 用途 |
| --- | --- |
| 01 / Thread | 两版共享的脸颊、耳廓、眼睛、手脚、针织围巾和纪念星。 |
| 02 / Desktop fibers | 35,328 束不透明渐尖毛带，预览与 GLB 使用。每束 3 个三角面，软法线沿母体朝外。 |
| 03 / Studio groom | 423,936 根曲线毛，固定随机种子。带权导向边经 Geometry Nodes 转为曲线，并读取逐点毛径。仅渲染启用。 |
| 04 / Portrait studio | 正交镜头、四色温柔光和背景纸；不随桌面分发。 |

打开 `thread.blend`，按 **F12** 查看完整毛发和摄影棚，默认实体视图只作姿态检查。若需编辑近景导向，打开集合 03 的显示器开关，隐藏集合 02，在 `Groom …` 网格上编辑。根部到尖端共享同一组权重，避免尾尖漂移。高低两套没有自动双向同步，长期修改请优先调整生成器。

## 资产归属

- `art/blender/thread.blend`：可编辑场景。空格播放 96 帧待机与击掌示例（第 1 帧待机，第 49 帧击掌）。选中 ThreadRig，打开视图叠加，进入 Pose Mode 检查骨骼。待机示例不是运行时动画库。
- `scripts/art/build-thread.py`：原始造型生成器。用变截面曲面建立脸颊、身体和尾巴，建立眉眼、肉垫、围巾绣线和挂坠。头身、四肢是独立蒙皮部件；尾巴是连续网格，每个截面最多两根骨骼共同控制。
- `scripts/art/groom.py`：按三角面积抽样、插值顶点色与蒙皮、梳理毛束和配置曲线节点。
- `scripts/art/studio.py`：配置摄影棚、织物表面、待机曲线及 Blender 存档。
- `apps/desktop/assets/thread.glb`：静止绑定姿态，不含动画。通过 esbuild 内嵌，桌宠用户无需安装 Blender。
- `apps/desktop/src/renderer/companion.ts`：Three.js 灯光和骨骼驱动。骨骼局部坐标沿用 Blender 的 Y 向前骨轴，根骨保留导出转换。改骨名、枢轴或静止姿态后同步检查眼睑和脚掌的局部偏移。
- `apps/desktop/assets/atlas/`：生成式插画，thread 为角色、props 为物件，均按三行三列定位。WebGL 不可用时只切换姿态，不等同骨骼动画。

## 维护

在仓库根目录重建初始模型（**会覆盖 .blend 和 .glb，手工改模前另存**）：

```powershell
& 'E:/Blender/blender-4.5.18-windows-x64/blender.exe' -b --factory-startup --python-exit-code 1 -P scripts/art/build-thread.py
npm run check
npm test
npm run test:desktop
```

仅重建实时资产时，可在 Blender 命令末尾追加 `-- --desktop-only`。手工维护已有模型时不要运行生成器。将骨架切回静止姿态，使用 [Blender glTF 导出器](https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html)，只导出集合 01、02 和骨架，选择 GLB、+Y Up、保留蒙皮和活动顶点色、关闭动画，替换运行时资产。参考 [Blender 蒙皮](https://docs.blender.org/manual/en/4.5/animation/armatures/skinning/parenting.html) 与 [曲线编辑](https://docs.blender.org/manual/en/4.5/editors/graph_editor/fcurves/introduction.html)。

## 验收

`tests/model.test.mjs` 验证文件不超过 16 MiB、内嵌资源、骨骼、权重、各区最低毛束数量、颜色属性以及眉毛、眼睛、高光和闭眼弧线各自绑定的骨骼。三维运行时按骨架、变换与材质合批，避免每颗绣线单独绘制。

点击线团后，近侧手臂抬起，独立腕骨抵消前臂旋转，心形掌垫朝向用户；眼、嘴、耳朵分开过渡。专注或自动小憩时，四段尾骨按绝对朝向计算局部旋转，把尾巴从身后绕至胸前。

双端共享移动曲线，首尾各 16% 时间用于加减速。步相跟随桌面位移，转身使用临界阻尼，尾巴四节有相位差。网络只同步行程，不同步逐帧姿态；两端眨眼时刻可能不同。桌面冒烟测试要求实际出现 3D 画布，不能以插画回退代替成功。人工复核浅色、深色背景下的尾尖裁切、闭眼、提起、松手、送达和折返。
