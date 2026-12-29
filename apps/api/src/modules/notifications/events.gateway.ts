import { WebSocketGateway, WebSocketServer, OnGatewayConnection } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service';
import { JwtService } from '@nestjs/jwt';

@WebSocketGateway({ namespace: '/events' })
export class EventsGateway implements OnGatewayConnection {
  @WebSocketServer() private server: Server;

  constructor(private jwt: JwtService, private auth: AuthService) {}

  async handleConnection(client: Socket) {
    try {
      const { sub, exp, ver } = this.jwt.verify(client.handshake.auth.token);
      if (!sub || !exp || !await this.auth.validateMaster(sub, ver)) return client.disconnect();
      await client.join('master:' + sub);
      // A password change or deactivation may have raced the room join.
      if (!await this.auth.validateMaster(sub, ver)) return client.disconnect();
      const timer = setTimeout(() => client.disconnect(), Math.max(0, exp * 1000 - Date.now()));
      client.once('disconnect', () => clearTimeout(timer));
    } catch { client.disconnect(); }
  }

  disconnectMaster(id:string) {
    this.server.in("master:" + id).disconnectSockets(true);
  }

  emitToMaster(masterId: string, event: string, data: unknown) {
    this.server.to('master:' + masterId).emit(event, data);
  }
}
