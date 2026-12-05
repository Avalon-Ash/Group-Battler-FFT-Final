# 外部查證：iPhone Safari 閃退（12-03，網路搜尋摘要，沒逐篇讀原文）

- 網頁程序沒有公開的固定上限。有 WebKit 工程師的說法是約 1.5 GB 的軟上限，記憶體吃緊時超過就可能被收掉；也有人回報 2 GB、3 GB。[277848](https://bugs.webkit.org/show_bug.cgi?id=277848)、[Apple 論壇 823061](https://developer.apple.com/forums/thread/823061)
- 「反覆發生問題」那頁的說明：網頁程序在吃緊時越過軟上限後被收掉。[279637](https://bugs.webkit.org/show_bug.cgi?id=279637)
- **最接近我們的案例**：iOS 16.4 測試版，WebGL 網頁的 GPU 程序一直長到被收掉，模擬器看不到；起因是 Metal 的 BufferSubData 最佳化，後來退回。[253172](https://bugs.webkit.org/show_bug.cgi?id=253172)。沒查到現行 iOS 仍有同樣問題的回報。我們每幀送約 2.3 MB，所以「少送」值得做，但只是推論。
- 另有 15.4 大量 bufferSubData 上傳當掉的回報。[239015](https://bugs.webkit.org/show_bug.cgi?id=239015)
- 沒有 Mac 的診斷：Windows 上有 `ios-webkit-debug-proxy` 與 [remote-debug-kit](https://github.com/HimbeersaftLP/ios-safari-remote-debug-kit)，要裝 iTunes、手機開網頁檢閱器，新版 iOS 可能不順；能不能看記憶體沒查到。先不用。
- ANGLE 的推論（只讀過 google/angle 主線原始碼，手機未驗證）：部分更新緩衝時，若緩衝還在使用，會另開整份容量的新緩衝並抄尾端；步距要 4 的倍數；索引每次更新會作廢 primitive restart 的掃描結果。
