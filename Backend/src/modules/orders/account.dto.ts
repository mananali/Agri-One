import { IsOptional, IsPhoneNumber, IsString, Length, Matches, MaxLength } from 'class-validator';

export class DeliveryAddressDto {
  @IsString() @Length(2, 120)
  shopName!: string;

  @IsPhoneNumber('IN')
  phone!: string;

  @IsString() @Length(2, 100)
  area!: string;

  @IsString() @Length(2, 100)
  district!: string;

  @IsString() @Length(6, 6) @Matches(/^\d{6}$/)
  pinCode!: string;
}

export class UpdateDeliveryAddressDto {
  @IsOptional() @IsString() @Length(2, 120)
  shopName?: string;

  @IsOptional() @IsPhoneNumber('IN')
  phone?: string;

  @IsOptional() @IsString() @Length(2, 100)
  area?: string;

  @IsOptional() @IsString() @Length(2, 100)
  district?: string;

  @IsOptional() @IsString() @Length(6, 6) @Matches(/^\d{6}$/)
  pinCode?: string;
}
