// Hiển thị các tùy chọn cài đặt hệ thống cho quản trị viên.
import { View } from 'react-native';
import { Text } from '../components/Typography';
import { type Api } from './models';
import { Action, Panel, s } from './ui';
import { layout } from './layout';
import { extra, type ViewName } from './navigation';
import { DetailRow, Identity } from './UsersScreen';
import { heading, renderResult } from './screenParts';
import { useData } from './data';
import { modes, type Policy } from './Screening';

export function SystemSettings({
  api,
  desktop,
  version,
  update,
  go,
  logout,
  logoutBusy,
}: {
  api: Api;
  desktop: boolean;
  version: number;
  update: () => void;
  go: (tab: ViewName) => void;
  logout: () => void;
  logoutBusy: boolean;
}) {
  const account = useData<{ name: string; email: string; avatar?: string; role: string }>(api, '/me', version);
  const policy = useData<Policy>(api, '/admin/screening/config', version);
  const status = useData<{ database: string }>(api, '/health', version);
  return (
    <>
      {heading(
        'Cài đặt hệ thống',
        'Quản lý phiên đăng nhập và kiểm tra hoạt động của EduShare.',
        <Action label="Cập nhật dữ liệu" icon="refresh" kind="strong" onPress={update} />,
      )}
      <View style={[layout.split, desktop && layout.splitRow]}>
        <View style={desktop && s.flex}>
          <Panel title="Tài khoản quản trị">
            {renderResult(
              account,
              (me) => (
                <>
                  <Identity person={me} caption="Quản trị viên" />
                  <DetailRow label="Email" value={me.email} />
                  <DetailRow label="Vai trò" value={me.role === 'admin' ? 'Quản trị viên' : 'Thành viên'} />
                </>
              ),
              update,
            )}
            <Action label="Đăng xuất" kind="danger" icon="log-out-outline" disabled={logoutBusy} onPress={logout} />
          </Panel>
        </View>
        <View style={desktop && s.flex}>
          <Panel title="Trạng thái hệ thống">
            {renderResult(
              status,
              (item) => (
                <>
                  <DetailRow label="API EduShare" value="Đang hoạt động" />
                  <DetailRow label="MongoDB" value={item.database === 'connected' ? 'Đã kết nối' : 'Chưa kết nối'} />
                </>
              ),
              update,
            )}
            {renderResult(
              policy,
              (item) => (
                <>
                  <DetailRow label="Khóa Gemini" value={item.ready ? 'Đã cấu hình' : 'Chưa cấu hình'} />
                  <DetailRow label="Kiểm duyệt" value={modes[item.settings.mode]} />
                </>
              ),
              update,
            )}
            <Action label="Cấu hình AI" kind="strong" onPress={() => go('policy')} />
          </Panel>
        </View>
      </View>
      <Panel title="Truy cập nhanh">
        <View style={s.wrap}>
          {extra
            .filter((link) => link.key !== 'policy')
            .map((link) => (
              <Action key={link.key} label={link.title} icon={link.icon} onPress={() => go(link.key)} />
            ))}
        </View>
        <Text style={s.muted}>
          Địa chỉ và thời gian do hai bên thỏa thuận. Mở chi tiết giao dịch để đối chiếu khi có tranh chấp.
        </Text>
      </Panel>
    </>
  );
}
