import { R3D_LOAD } from '../../../constants/render3d';

/** 再抓一次也不會好的：檔案不存在、沒有權限（4xx）；429 是伺服器要我們慢一點，值得再試 */
const CLIENT_ERROR = 400, TOO_MANY_REQUESTS = 429, SERVER_ERROR = 500;
const isPermanent = (status: number): boolean => status >= CLIENT_ERROR && status < SERVER_ERROR && status !== TOO_MANY_REQUESTS;

/** 下載一個檔；伺服器忙（5xx、429）或斷線時隔一下再抓，最多 R3D_LOAD.FETCH_TRIES 次，每次等的時間加倍 */
export async function fetchBytes(url: string): Promise<ArrayBuffer> {
    for (let attempt = 1; ; attempt++) {
        let error: unknown;
        try {
            const res = await fetch(url);
            if (res.ok) return await res.arrayBuffer();
            error = new Error(`HTTP ${res.status} ${res.statusText}`);
            if (isPermanent(res.status)) throw error;
        } catch (e) {
            if (e === error) throw e;
            error = e;
        }
        if (attempt >= R3D_LOAD.FETCH_TRIES) throw error;
        await new Promise((resolve) => setTimeout(resolve, R3D_LOAD.FETCH_RETRY_MS * 2 ** (attempt - 1)));
    }
}
