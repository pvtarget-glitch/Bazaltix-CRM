import { Column, Entity, Index, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne } from 'typeorm';
import { Client } from '../clients/entities/client.entity';
import { Master } from '../masters/entities/master.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() name: string;
}

export const stages = ['new', 'active', 'done', 'cancelled'] as const;
export type Stage = typeof stages[number];

@Entity('work_orders')
@Index(['organizationId','createdAt'])
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') organizationId: string;
  @Column() title: string;
  @Column("varchar",{nullable:true}) cmsRequestId:string|null;
  @Column("timestamptz",{nullable:true}) startsAt: Date | null;
  @Column("timestamptz",{nullable:true}) endsAt: Date | null;
  @Column("uuid",{nullable:true}) bookingId: string | null;
  @Column({type:"text",default:""}) description: string;
  @Column({default:1}) revision: number;
  @Column({type: 'enum', enum: [...stages], default:'new'}) stage: Stage;
  @ManyToOne(() => Client, {nullable:false}) client: Client;
  @Column('uuid') clientId: string;
  @ManyToOne(() => Master, {nullable:false}) assignee: Master;
  @Column('uuid') assigneeId: string;
  @CreateDateColumn() createdAt: Date;
}
