import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {FormGroupDirective} from '@angular/forms';
import {describe, expect, it} from 'vitest';
import {Field, VocabularyLookup} from '../../../../domain/dynamic-form-model';
import {FormControlService} from '../../../../services/form-control.service';
import {VocabularyFieldComponent} from './vocabulary-field.component';

// The options ng-select gets, and the properties it labels and stores them by; ng-select itself isn't rendered.
const options = (configure: (field: Field) => void, vocabularies: VocabularyLookup | null = null) => {
  TestBed.configureTestingModule({providers: [provideRouter([]), {provide: FormGroupDirective, useValue: {}},
    {provide: FormControlService, useValue: {}}]});
  TestBed.overrideComponent(VocabularyFieldComponent, {set: {template: '', imports: []}});
  const fixture = TestBed.createComponent(VocabularyFieldComponent);
  const field = new Field();
  field.name = 'type';
  field.typeInfo.type = 'select';
  configure(field);
  fixture.componentRef.setInput('fieldData', field);
  fixture.componentRef.setInput('vocabularies', vocabularies);
  const component = fixture.componentInstance;
  return {items: component.items(), bindLabel: component.bindLabel(), bindValue: component.bindValue()};
};

describe('VocabularyFieldComponent options', () => {
  it('labels a select field\'s {id, label} values by their label, as the changelog type gives them', () => {
    const values = [{id: 'Added', label: 'Added'}, {id: 'Fixed', label: 'Fixed'}];
    expect(options(field => field.typeInfo.values = values as unknown as string[]))
      .toEqual({items: values, bindLabel: 'label', bindValue: 'id'});
  });

  it('labels a vocabulary\'s entries by their name', () => {
    const vocabulary = [{id: 'target_user-researchers', name: 'Researchers'}];
    expect(options(field => {
      field.typeInfo.type = 'vocabulary';
      field.typeInfo.values = null as unknown as string[];
      field.typeInfo.vocabulary = 'Target user';
    }, {'Target user': vocabulary})).toEqual({items: vocabulary, bindLabel: 'name', bindValue: 'id'});
  });

  it('uses the label and id fields the model names', () => {
    const result = options(field => {
      field.typeInfo.values = [{key: 'a', title: 'A'}] as unknown as string[];
      field.typeInfo.properties = {labelField: 'title', idField: 'key'};
    });
    expect([result.bindLabel, result.bindValue]).toEqual(['title', 'key']);
  });
});
