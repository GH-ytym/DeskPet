# 线团 · 从模型到桌角

## 实现选择

[Desktop Mate 商店页](https://store.steampowered.com/app/3301060/Desktop_Mate/) 展示了桌面上的 3D 角色互动；它是体验参考，不代表我们知道对方内部的建模方法。对照 [Live2D 变形器](https://docs.live2d.com/en/cubism-editor-manual/deformer/) 和 [Spine 网格权重](https://esotericsoftware.com/spine-weights)，2D 分层能做局部运动，但跨屏折返需要正面、侧面之间连续转身。这里选择了实体网格、正交相机和运行时骨骼驱动。插画只负责面板、道具和回退。

## 资产归属

- `art/blender/thread.blend`：可编辑场景。空格播放 96 帧待机示例。选中 ThreadRig，打开视图叠加，进入 Pose Mode 检查骨骼。待机示例不是运行时动画库。
- `scripts/art/build-thread.py`：原始造型生成器。用变截面曲面建立脸颊、身体和尾巴，以独立材质表现奶油毛、围巾、铃铛和高光。头身、四肢是独立蒙皮部件；尾巴是一张连续网格，每个截面最多两根骨骼共同控制。没有逐根毛发模拟。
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

手工维护已有模型时不要运行生成器。将骨架切回静止姿态，使用 [Blender glTF 导出器](https://docs.blender.org/manual/en/4.5/addons/import_export/scene_gltf2.html)，选择 GLB、+Y Up、保留蒙皮、关闭动画，替换运行时资产。参考 [Blender 蒙皮](https://docs.blender.org/manual/en/4.5/animation/armatures/skinning/parenting.html) 与 [曲线编辑](https://docs.blender.org/manual/en/4.5/editors/graph_editor/fcurves/introduction.html)。

## 验收

双端共享移动曲线，首尾各 16% 时间用于加减速。步相跟随桌面位移，转身使用临界阻尼，尾巴四节有相位差。网络只同步行程，不同步逐帧姿态；两端眨眼时刻可能不同。桌面冒烟测试要求实际出现 3D 画布，不能以插画回退代替成功。人工复核浅色、深色背景下的尾尖裁切、闭眼、提起、松手、送达和折返。
