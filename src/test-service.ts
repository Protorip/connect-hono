import { create, createFileRegistry } from "@bufbuild/protobuf";
import {
  DescriptorProtoSchema,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FieldDescriptorProtoSchema,
  FileDescriptorProtoSchema,
  MethodDescriptorProtoSchema,
  MethodOptions_IdempotencyLevel,
  MethodOptionsSchema,
  ServiceDescriptorProtoSchema,
} from "@bufbuild/protobuf/wkt";
import type { DescService } from "@bufbuild/protobuf";

const file = create(FileDescriptorProtoSchema, {
  name: "example/v1/echo.proto",
  package: "example.v1",
  syntax: "proto3",
  messageType: [
    create(DescriptorProtoSchema, {
      name: "SayRequest",
      field: [
        create(FieldDescriptorProtoSchema, {
          name: "sentence",
          number: 1,
          label: FieldDescriptorProto_Label.OPTIONAL,
          type: FieldDescriptorProto_Type.STRING,
          jsonName: "sentence",
        }),
      ],
    }),
    create(DescriptorProtoSchema, {
      name: "SayResponse",
      field: [
        create(FieldDescriptorProtoSchema, {
          name: "sentence",
          number: 1,
          label: FieldDescriptorProto_Label.OPTIONAL,
          type: FieldDescriptorProto_Type.STRING,
          jsonName: "sentence",
        }),
      ],
    }),
  ],
  service: [
    create(ServiceDescriptorProtoSchema, {
      name: "EchoService",
      method: [
        create(MethodDescriptorProtoSchema, {
          name: "Say",
          inputType: ".example.v1.SayRequest",
          outputType: ".example.v1.SayResponse",
        }),
        create(MethodDescriptorProtoSchema, {
          name: "Ping",
          inputType: ".example.v1.SayRequest",
          outputType: ".example.v1.SayResponse",
          options: create(MethodOptionsSchema, {
            idempotencyLevel: MethodOptions_IdempotencyLevel.NO_SIDE_EFFECTS,
          }),
        }),
        create(MethodDescriptorProtoSchema, {
          name: "Unimplemented",
          inputType: ".example.v1.SayRequest",
          outputType: ".example.v1.SayResponse",
        }),
      ],
    }),
  ],
});

const registry = createFileRegistry(file);
const service = registry.getService("example.v1.EchoService");
if (!service) {
  throw new Error("Failed to build EchoService descriptor");
}

export const EchoService: DescService = service;
