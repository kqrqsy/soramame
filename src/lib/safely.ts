/**
 * 保存などの処理を行い、失敗したらメッセージを出す（アプリは止めない）
 */
export async function safely(action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (error) {
    console.error(error);
    window.alert('保存に失敗しました。もう一度お試しください。');
  }
}
